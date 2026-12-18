# Backup and restore drill (production database)

Written 2026-12-17 for the owner. **Status: not yet run on production.** Parts A and B were tested on 2026-12-17 against a fake database (Postgres 17 with SSL, built from the SQL files in `docs/testing/sql/`, made-up rows). Not covered by that test: the connection to Supabase itself, and section 5. Fill in section 7 after the first real drill.

The goal is to answer one question: *if the production database were lost today, could we get the courses and the students' access back?*

Part A takes a backup and only **reads** production. Part B restores it into a throwaway database on the laptop and never connects to production. About 20 to 30 minutes the first time.

## 0. What is and is not in the backup

| In the backup (Supabase, `public` schema) | Tables |
|---|---|
| Who has access to what | `user_enrollments` |
| Courses, cohorts, lessons, labs, banners, settings, e-mail templates | `content_docs` |
| Coupons | `coupons` |
| Student progress | `video_progress`, `assignment_progress`, `exam_progress`, `exam_attempts`, `user_stats` |
| Lab submissions and unlocked solutions | `lab_attempts`, `lab_solution_unlocks` |
| Comments and likes | `video_comments`, `video_likes` |
| Notifications | `notifications`, `notification_reads` |
| Admin history and keys (hashed) | `admin_audit`, `admin_activity_log`, `api_keys` |
| Database functions | `rate_limit_hit`, `rate_limit_take`, `lab_unlock_solution` |

**Not in this backup:**

- **User accounts** are in Clerk. Every row above points to a Clerk user id, so restored data is only useful with the same Clerk application. Export the users from the Clerk dashboard on the same day.
- **Payment records** are in Razorpay.
- **Videos** are on YouTube.
- **Environment variables** are in Vercel. Keep a copy in a password manager.
- **Code and SQL files** are in git.

## 1. Before you start

1. Open Docker Desktop and wait until it says it is running.
2. Download the Postgres image (once, roughly 150 MB). This is the only download. On an office laptop, check that it is allowed.
   ```sh
   docker pull postgres:17
   ```
3. In the Supabase dashboard, open the **production** project, press **Connect** and choose **Session pooler**. Note the *host* and the *user* (it looks like `postgres.abcdefgh`). Have the database password ready.
4. Know where the file will live. A backup holds students' data. It goes **outside this repository**, never into git, chat, e-mail or a Jira ticket. If this is an office laptop, decide first whether that data may be stored on it.

## Part A: take the backup (reads production)

Run everything in **one** Terminal window, in order.

**A1. Connection details.** Replace the two `paste-...` values, then run the block.

```sh
export PGHOST='paste-the-host-here'
export PGUSER='paste-the-user-here'
export PGPORT=5432 PGDATABASE=postgres PGSSLMODE=require
export DIR="$HOME/Backups/shivam-portfolio/$(date +%F)"
mkdir -p "$DIR" && chmod 700 "$DIR"
prod() { docker run --rm -e PGHOST -e PGUSER -e PGPORT -e PGDATABASE -e PGSSLMODE -e PGPASSWORD -v "$DIR:/backup" postgres:17 "$@"; }
```

Then run this line **by itself** and type the password when it asks. Nothing appears as you type, and it stays out of the shell history.

```sh
read -s "PGPASSWORD?Database password: "; export PGPASSWORD; echo
```

**A2. Check the connection and the server version.**

```sh
prod psql -c 'show server_version;'
```

You should see a version number starting with 17 or lower. If it is **18 or higher, stop**: replace `postgres:17` with that major version everywhere in this document. If it cannot connect, re-check the host, user and password; do not go on.

**A3. Write down how many rows each table has.** This is what the restore will be compared with.

```sh
cat > "$DIR/counts.sql" <<'SQL'
select table_name || ' ' ||
       (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', table_name), false, true, '')))[1]::text
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name collate "C";
SQL

prod psql -At -f /backup/counts.sql -o /backup/counts-production.txt
cat "$DIR/counts-production.txt"
```

You should see one line per table, such as `coupons 12`.

**A4. Take the backup.**

```sh
prod pg_dump --format=custom --schema=public --file=/backup/production.dump
ls -lh "$DIR"
```

You should see `production.dump` with a size above zero and no error message.

**A5. Forget the production password.** Part B must not be able to reach production.

```sh
unset PGPASSWORD PGHOST PGUSER PGPORT PGDATABASE PGSSLMODE; unfunction prod
```

## Part B: prove it restores (laptop only)

**B1. Start an empty database.** It exists only inside Docker and opens no port.

```sh
docker run -d --name restore-drill -e POSTGRES_PASSWORD=drill -v "$DIR:/backup" postgres:17
sleep 10
drill() { docker exec restore-drill "$@"; }
drill pg_isready -h 127.0.0.1 -U postgres
```

You should see `accepting connections`. If not, wait a few seconds and run the last line again.

**B2. Add the few things Supabase has and plain Postgres does not** (its roles and helper schemas, which the policies and defaults mention).

```sh
drill psql -U postgres -c "
  create role anon; create role authenticated; create role service_role;
  create schema extensions;
  create extension if not exists pgcrypto schema extensions;
  create extension if not exists \"uuid-ossp\" schema extensions;
  create schema auth;
  create function auth.uid()  returns uuid  language sql as 'select null::uuid';
  create function auth.role() returns text  language sql as 'select null::text';
  create function auth.jwt()  returns jsonb language sql as 'select null::jsonb';
"
```

**B3. Restore.**

```sh
drill pg_restore -U postgres -d postgres --clean --if-exists --no-owner --no-privileges /backup/production.dump
```

Ideally this prints nothing. **If it prints errors, copy them and do not delete anything yet.** An error about a policy or a role is a gap in B2; an error about a table or its data is a real problem with the backup.

**B4. Compare the row counts.**

```sh
rm -f "$DIR/counts-drill.txt"
drill psql -U postgres -At -f /backup/counts.sql -o /backup/counts-drill.txt \
  && diff "$DIR/counts-production.txt" "$DIR/counts-drill.txt" && echo "MATCH" || echo "NO MATCH"
```

You should see `MATCH`. `NO MATCH`, with the differences or an error above it, means stop and read that first. A table that differs by a row or two can simply have changed between A3 and A4 (someone watched a lesson). `user_enrollments`, `coupons` or `content_docs` differing, or a missing table, is a fail.

**B5. Check that the things that matter are readable,** not just counted.

```sh
drill psql -U postgres -c "select kind, status, count(*) from content_docs group by 1, 2 order by 1, 2;"
drill psql -U postgres -c "select proname from pg_proc where proname in ('rate_limit_hit','rate_limit_take','lab_unlock_solution') order by 1;"
```

You should see your published courses, curricula and labs in the first, and all three function names in the second.

**B6. Clean up.** This removes only the throwaway database. The backup file stays.

```sh
docker rm -f -v restore-drill
unfunction drill
```

## 5. If production is ever really lost

The drill proves the file is good. A real recovery adds these steps, and they are **not** covered by the drill:

1. **Do not restore on top of the broken project.** Create a new Supabase project, so the old one stays available for investigation.
2. Restore `production.dump` into it, this time **without** `--no-privileges` and without step B2 (Supabase already has those roles).
3. Before any traffic: check that row level security is on and that `anon` cannot read the learner tables (`docs/SUPABASE_HARDENING.md`). A restore that works but is open to the public is worse than downtime.
4. Point Vercel at the new project (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and redeploy.
5. Compare enrolments with Razorpay payments made after the backup date, and grant the missing ones in the admin portal.

## 6. After the drill

- Take a new backup (Part A only) **weekly**, and always before running SQL on production or starting phase 6e.
- Repeat Part B every few months and after any new table.
- Keep the last four backups and a copy of one somewhere that is not this laptop, encrypted.

## 7. Drill log

| Date | Server version | Dump size | Row counts matched | Problems and fixes |
|---|---|---|---|---|
| | | | | |
