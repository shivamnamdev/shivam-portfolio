-- STEP 11b (SCP-142, Open Labs slice L3): one row per Submit of a signed-in learner on a lab challenge.
-- Safe: creates one new table (and an index), changes no existing data. Run on QA first, then production. Rollback at the bottom.
-- Written and read only by the server with the service role: row level security is on and nothing is granted to the browser roles.
-- Until this file is run, Submit still grades and shows the result; it says "not saved" and the solution stays hidden.
-- Guests (signed out, on the one open challenge of a track) are never stored (docs/architecture/open-labs.md section 3a).

create table if not exists public.lab_attempts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            text not null,                        -- Clerk user id
  challenge_slug     text not null,                        -- content_docs key of kind 'lab_challenge'
  track_slug         text not null,
  challenge_version  integer not null,                     -- content_docs.version when graded, so an edit never rewrites history
  submitted          text not null check (char_length(submitted) <= 65536),
  passed             integer not null check (passed >= 0),
  total              integer not null check (total >= 1 and passed <= total),
  score              integer not null check (score >= 0),  -- points earned: the challenge's points times passed / total, rounded down
  hints_used         integer not null default 0 check (hints_used between 0 and 20),
  duration_ms        integer not null default 0 check (duration_ms >= 0),
  created_at         timestamptz not null default now()
);

create index if not exists lab_attempts_user_challenge on public.lab_attempts (user_id, challenge_slug, created_at desc);

alter table public.lab_attempts enable row level security;   -- no policy: deny all except the service role
revoke all on public.lab_attempts from anon, authenticated;

-- Check (2 queries):
--   select relrowsecurity from pg_class where oid = 'public.lab_attempts'::regclass;   -- true
--   select grantee, privilege_type from information_schema.role_table_grants where table_name = 'lab_attempts' and grantee in ('anon','authenticated');   -- no rows

-- ROLLBACK (deletes every saved lab attempt):
--   drop table if exists public.lab_attempts;
