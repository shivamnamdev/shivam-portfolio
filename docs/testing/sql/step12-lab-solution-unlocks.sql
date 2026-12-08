-- STEP 12 (SCP-142, docs/architecture/labs-open-and-solution-points.md): which lab solutions a learner has opened, and what each cost.
-- 2 solutions per track are free (cost 0); after that a solution costs points (course XP + lab points - points already spent).
-- Safe: creates one new table and one function, changes no existing data. Run on QA first, then production. Rollback at the bottom.
-- Written and read only by the server with the service role: row level security is on and nothing is granted to the browser roles.
-- Until this file is run, the Solution tab says "Solutions are not available yet" and nothing is charged.

create table if not exists public.lab_solution_unlocks (
  user_id         text not null,                         -- Clerk user id
  challenge_slug  text not null,                         -- content_docs key of kind 'lab_challenge'
  track_slug      text not null,
  cost            integer not null check (cost >= 0),    -- 0 = one of the free solutions of the track
  created_at      timestamptz not null default now(),
  primary key (user_id, challenge_slug)                  -- a solution is opened (and paid for) once
);

alter table public.lab_solution_unlocks enable row level security;   -- no policy: deny all except the service role
revoke all on public.lab_solution_unlocks from anon, authenticated;

-- Opens one solution for one learner, in one transaction:
--   already opened              -> { "unlocked": true, "cost": <what it cost then>, "already": true }
--   a free one left in the track -> inserts cost 0
--   else p_earned - spent >= p_price -> inserts cost p_price
--   else                        -> { "refused": "points", "balance": <p_earned - spent> }
-- p_earned (course XP + lab points) is computed by the server; points are only ever added to it, never taken away.
-- The advisory lock holds every other unlock of the same learner until this one commits, so two tabs cannot overspend.
create or replace function public.lab_unlock_solution(p_user text, p_challenge text, p_track text, p_price integer, p_free_per_track integer, p_earned integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  prior integer;
  free_used integer;
  spent integer;
begin
  perform pg_advisory_xact_lock(hashtext('lab_unlock:' || p_user));

  select cost into prior from public.lab_solution_unlocks where user_id = p_user and challenge_slug = p_challenge;
  if found then
    return jsonb_build_object('unlocked', true, 'cost', prior, 'already', true);
  end if;

  select count(*) into free_used from public.lab_solution_unlocks where user_id = p_user and track_slug = p_track and cost = 0;
  if free_used < p_free_per_track then
    insert into public.lab_solution_unlocks (user_id, challenge_slug, track_slug, cost) values (p_user, p_challenge, p_track, 0);
    return jsonb_build_object('unlocked', true, 'cost', 0, 'already', false);
  end if;

  select coalesce(sum(cost), 0) into spent from public.lab_solution_unlocks where user_id = p_user;
  if p_earned - spent < p_price then
    return jsonb_build_object('refused', 'points', 'balance', p_earned - spent);
  end if;

  insert into public.lab_solution_unlocks (user_id, challenge_slug, track_slug, cost) values (p_user, p_challenge, p_track, p_price);
  return jsonb_build_object('unlocked', true, 'cost', p_price, 'already', false);
end $$;

revoke all on function public.lab_unlock_solution(text, text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.lab_unlock_solution(text, text, text, integer, integer, integer) to service_role;

-- Check (3 queries):
--   select relrowsecurity from pg_class where oid = 'public.lab_solution_unlocks'::regclass;   -- true
--   select grantee, privilege_type from information_schema.role_table_grants where table_name = 'lab_solution_unlocks' and grantee in ('anon','authenticated');   -- no rows
--   select has_function_privilege('anon', 'public.lab_unlock_solution(text,text,text,integer,integer,integer)', 'execute');   -- false

-- ROLLBACK (forgets every opened solution; learners would get their 2 free ones per track again):
--   drop function if exists public.lab_unlock_solution(text, text, text, integer, integer, integer);
--   drop table if exists public.lab_solution_unlocks;
