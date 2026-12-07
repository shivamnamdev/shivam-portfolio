-- STEP 11a (SCP-142, Open Labs slice L1): let content_docs hold lab tracks and lab challenges.
-- content_docs.kind has a CHECK constraint (step 7) that lists the allowed kinds; the labs admin API stores 'lab_track' and 'lab_challenge'.
-- Run on QA first, then production, outside class hours. Safe to run twice. Nothing reads these kinds until the labs routes are deployed.
-- No new table. The learner table lab_attempts comes later with slice L3 (step 11b).

alter table public.content_docs drop constraint if exists content_docs_kind_check;
alter table public.content_docs add constraint content_docs_kind_check
  check (kind in ('course', 'cohort', 'curriculum', 'banner', 'email_template', 'setting', 'lab_track', 'lab_challenge'));

-- Check:
--   select pg_get_constraintdef(oid) from pg_constraint where conname = 'content_docs_kind_check';   -- lists lab_track and lab_challenge
--   insert into public.content_docs (kind, key, doc, created_by, updated_by) values ('lab_track', 'zz-check', '{}', 'sql', 'sql');   -- succeeds
--   delete from public.content_docs where kind = 'lab_track' and key = 'zz-check';

-- Rollback (delete lab rows first, or the old constraint cannot be re-added):
--   delete from public.content_docs where kind in ('lab_track', 'lab_challenge');
--   alter table public.content_docs drop constraint if exists content_docs_kind_check;
--   alter table public.content_docs add constraint content_docs_kind_check
--     check (kind in ('course', 'cohort', 'curriculum', 'banner', 'email_template', 'setting'));
