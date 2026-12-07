# Database Architecture (Supabase)

All tables are secured via Row Level Security (RLS). Currently, policies are set to allow public authenticated read/writes, managed strictly by the Next.js frontend logic.

### 1. `user_enrollments`
Tracks which student owns which course.
- `id` (UUID)
- `user_id` (Text - Clerk ID)
- `user_email` (Text)
- `user_name` (Text)
- `course_slug` (Text - e.g., 'python-beginners')
- `coupon_used` (Text - the coupon code used, if any)
- `plan_id` (Text, optional - the pricing plan of a plan-based course; added by `docs/SUPABASE_PLAN_COLUMN.md`, null for older rows; the code works without the column)
- `enrolled_at` (Timestamp)

### 2. `video_progress`
Tracks which specific videos a student has marked as complete.
- `id` (UUID)
- `user_id` (Text - Clerk ID)
- `course_slug` (Text)
- `video_id` (Text - YouTube ID)
- `completed_at` (Timestamp)
- *Unique Constraint: user_id + course_slug + video_id*

### 3. `video_comments`
Tracks Q&A discussion board posts under videos.
- `id` (UUID)
- `video_id` (Text - YouTube ID)
- `user_id` (Text - Clerk ID)
- `user_name` (Text)
- `user_image` (Text - Clerk Image URL)
- `content` (Text - Comment Body)
- `created_at` (Timestamp)

### 4. `assignment_progress`
Tracks student code submissions from the Interactive IDE.
- `id` (UUID)
- `user_id` (Text - Clerk ID)
- `user_name` (Text - Clerk Name/Email)
- `course_slug` (Text)
- `video_id` (Text - YouTube ID)
- `submitted_code` (Text - Raw Python Code)
- `completed_at` (Timestamp)
- *Unique Constraint: user_id + course_slug + video_id*
### `exam_attempts` (SCP-115)

`attempt_no` is assigned by a BEFORE INSERT trigger (`docs/testing/sql/step11-exam-attempt-number.sql`, SCP-118): the learner's highest saved number for the course plus one, whatever the server sends.

One row per exam submission, written by `POST /api/learning/exam-grade` (service role only; RLS on, nothing granted to the browser roles). Created by `docs/testing/sql/step10-exam-attempts.sql` (with rollback). If it is missing the exam still grades and mails, and the server logs "exam attempt not saved".
- `id` (UUID), `user_id` (Text, Clerk id), `user_name`, `user_email`, `course_slug`, `attempt_no` (Integer, 1 or more), `score` (0 to 100), `passed` (Boolean), `code` (Text, the submitted program, at most 200,000 characters), `notes` (JSONB, `[{ q, label, passed, note }]`), `mail_learner` and `mail_owner` (`pending`, `sent`, `failed` or `skipped`), `created_at`.
- Unique: `user_id + course_slug + attempt_no`. Index: `created_at desc`.
### `rate_limits` (SCP-69, SCP-73)
Counter for the server-side limits on `/api/send-email` (5 per 10 minutes per IP, 200 a day for the site) and `/api/track-time` (1 per 55 seconds per learner).
- `key` (Text, for example `send-email:ip:1.2.3.4` or `track-time:<clerk id>`), `window_start` (Timestamp), `hits` (Integer). Primary key: `key + window_start`.
- Written only through the function `rate_limit_hit(key, window_seconds, limit)` with the service role; RLS on, no policy, no anon or authenticated grants. Created by `docs/testing/sql/step6-rate-limits.sql` (with rollback). If it is missing the routes fail open and log "rate limit unavailable".

### `content_docs` kinds for Open Labs (SCP-142)
Labs reuse `content_docs` (no new table): `lab_track` (a group such as "Python basics") and `lab_challenge` (one problem, with a `draft` and a `published` copy inside `doc`). The kind CHECK constraint is widened by `docs/testing/sql/step11a-lab-doc-kinds.sql` (with rollback). The learner table `lab_attempts` (one row per Submit of a signed-in learner: user, challenge slug and version, submitted code, passed, total, score, hints used, duration; RLS on, no browser grants, written only by `POST /api/labs/challenges/{slug}/submit`) is created by `docs/testing/sql/step11b-lab-attempts.sql` (with rollback). Shapes: `docs/architecture/open-labs.md` section 4.
