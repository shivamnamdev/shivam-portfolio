# Admin API: sample requests

Ready-to-paste bodies for manual CRUD testing of `/api/admin/v1/**` (Swagger UI: `/admin/api-docs`).
Names start with `demo-` so they are easy to tell apart from test data (`qa-aapi-*`). Expiry dates must stay in the future: change the year if they pass.
Walkthrough and production checklist: [admin-api-manual-guide.md](admin-api-manual-guide.md). Test plan: [prd/17-admin-api.md](prd/17-admin-api.md).

Coupons and cohorts made here do **not** affect checkout or the learner site until phase 5 (checkout still uses `data/coupons.ts` and `data/courses.ts`).

## 1. Courses

`POST /courses` (result: `status: draft`, `version: 1`)
```json
{
  "slug": "demo-python",
  "title": "Demo Python Foundation",
  "summary": "Manual test course",
  "pitch": {
    "vsl": { "headlinePart1": "Don't just learn Python.", "headlineHighlight": "UNDERSTAND IT", "ctaLabel": "Enroll Now" },
    "painPoints": { "oldWay": ["Random tutorials"], "newWay": ["Structured cohort"] },
    "outcomes": ["Build strong coding logic"]
  }
}
```

`PATCH /courses/demo-python` with header `If-Match: <version>` (use the version from the last answer; a stale one gives 409)
```json
{ "title": "Demo Python Foundation (renamed)", "summary": "Updated summary" }
```

`POST /courses/demo-python/duplicate`
```json
{ "slug": "demo-python-copy", "title": "Copy of Demo Python" }
```

Status steps (no body): `POST /courses/demo-python/publish`, `/unpublish`, `/archive`, `/restore`. A step out of order gives 422.

## 2. Cohorts

`POST /cohorts` (single price)
```json
{
  "slug": "demo-python-b1",
  "courseSlug": "demo-python",
  "title": "Demo Python Batch 1",
  "statusText": "Open for enrolment",
  "demoOffer": "Early bird",
  "duration": "6-8 Weeks | Sat & Sun",
  "contactPhone": "+91 70570 34840",
  "enrollmentClosed": false,
  "listed": true,
  "startsAt": "2027-01-10T00:00:00Z",
  "endsAt": "2027-03-10T00:00:00Z",
  "pricing": { "kind": "single", "inr": { "amount": 1999, "original": 2499 }, "usd": { "amount": 25, "original": 40 } },
  "whatsappLink": "https://chat.whatsapp.com/demo-group",
  "liveLink": "https://meet.google.com/demo-live"
}
```

`POST /cohorts` (plans)
```json
{
  "slug": "demo-python-b2",
  "courseSlug": "demo-python",
  "title": "Demo Python Batch 2 (plans)",
  "pricing": {
    "kind": "plans",
    "currency": "INR",
    "plans": [
      { "id": "community", "name": "Community Plan", "subtitle": "For aspiring engineers", "price": { "amount": 1999, "original": 2499 }, "features": ["Live classes", "Certificate", "Daily assignments"] },
      { "id": "personal", "name": "Personal Plan", "subtitle": "With mentorship", "price": { "amount": 2999, "original": 4999 }, "popular": true, "features": ["Everything in Community", "Two 1-on-1 calls", "Direct WhatsApp access"] }
    ]
  }
}
```

`PATCH /cohorts/demo-python-b1` with header `If-Match: <version>`
```json
{ "duration": "8 Weeks", "pricing": { "kind": "single", "inr": { "amount": 2199, "original": 2499 } }, "liveLink": "" }
```

More calls:
- `GET /cohorts/demo-python-b1` shows no links; `GET /cohorts/demo-python-b1/links` shows them.
- `POST /cohorts/demo-python-b1/close-enrolment` and `/open-enrolment`.
- `POST /cohorts/demo-python-b1/publish` (also `/unpublish`, `/archive`, `/restore`).

## 3. Coupons

Open for all, `POST /coupons`
```json
{ "code": "WELCOME20", "kind": "everyone", "discount": { "type": "percentage", "percent": 20 }, "expiresAt": "2027-03-31T00:00:00Z" }
```

Fixed amount with a scope and a limit
```json
{
  "code": "FLAT200",
  "kind": "everyone",
  "discount": { "type": "fixed", "inr": 200, "usd": 3 },
  "expiresAt": "2027-03-31T00:00:00Z",
  "appliesTo": { "cohortSlugs": ["demo-python-b2"], "planIds": ["personal"] },
  "maxRedemptions": 50
}
```

Selected students (they must have signed up; `GET /learners?q=mavish` is the picker)
```json
{
  "code": "STUDENTS50",
  "kind": "selected",
  "discount": { "type": "percentage", "percent": 50 },
  "expiresAt": "2027-02-28T00:00:00Z",
  "users": ["shivamnamdev.edu@gmail.com", "mavish.ps8@gmail.com"]
}
```
`PATCH /coupons/STUDENTS50`
```json
{ "users": ["mavish.ps8@gmail.com"] }
```

One named one-time code
```json
{ "code": "ONCE-AMIT", "kind": "single-use", "discount": { "type": "percentage", "percent": 100 }, "expiresAt": "2027-01-31T00:00:00Z" }
```

25 random one-time codes, `POST /coupons/generate` with header `Idempotency-Key: demo-workshop-0001` (sending it twice returns the same codes with `repeated: true`)
```json
{ "count": 25, "discount": { "type": "fixed", "inr": 500 }, "expiresAt": "2027-01-31T00:00:00Z" }
```

Change or void: `PATCH /coupons/WELCOME20`
```json
{ "active": false }
```
```json
{ "active": true, "expiresAt": "2027-06-30T00:00:00Z" }
```
On a one-time code, `{ "active": false }` makes the state `voided`.
Filters: `GET /coupons?state=unused`, `?state=voided`, `?q=FLAT`.

## 4. Calls that must be refused

| Call | Body | Expected |
|---|---|---|
| `POST /coupons` | `WELCOME20` without `expiresAt` | 400 |
| `POST /coupons` | `{ "code": "OLD1", "kind": "everyone", "discount": {"type":"percentage","percent":10}, "expiresAt": "2020-01-01T00:00:00Z" }` | 400 |
| `POST /coupons` | kind `selected` with `"users": ["nobody@example.com"]` | 400 naming the e-mail |
| `POST /cohorts` | price `"amount": 0.4` | 400 |
| `POST /cohorts` | `"whatsappLink": "http://insecure.example"` | 400 |
| `POST /coupons` | `FLAT-TINY`: fixed `inr` 1998.6, scoped to `demo-python-b2` plan `community` | 422 (would leave 0.40) |
| `POST /coupons` | `FREE1999`: fixed `inr` 1999, same scope | 201 (exactly zero is allowed) |
| `DELETE /courses/demo-python` | while cohorts exist | 422 |
| `POST /courses` | the same slug twice | 409 |
| `PATCH` a course or cohort | stale or missing `If-Match` | 409 / 428 |

## 5. API keys and audit

`POST /api-keys` (the `token` is shown once)
```json
{ "name": "my script", "level": "admin" }
```
A `"level": "staff"` key can read but not write. No key can list or create keys. Revoke with `DELETE /api-keys/{id}`.
`GET /audit` and `GET /audit?resource=coupon&action=create` show every change above.

Using a key from the terminal:
```bash
curl -H "Authorization: Bearer tmk_<id>_<secret>" http://localhost:3000/api/admin/v1/courses
```

## 6. Cleanup order

Coupons first (a used one is refused: deactivate it instead), then cohorts, then courses (`demo-python`, `demo-python-copy`).

## 7. Curriculum (phase 2)

The cohort must exist (use `demo-python-b1` from section 2). The first write creates the curriculum; every later write needs `If-Match: <version>` (the `version` in the last answer). Lesson ids are YouTube ids (11 characters) or `doc-...`. Assignment links must be on `raw.githubusercontent.com`.

`PUT /curriculum/demo-python-b1` (first write, no header)
```json
{
  "modules": [
    { "title": "Module 1: Python Fundamentals", "lessons": [
      { "id": "OkK3E7ApZ4Q", "title": "Python Basics & Setup",
        "assignment": { "title": "Day 01: Introduction", "rawUrl": "https://raw.githubusercontent.com/shivamnamdev/learn-python-step-by-step/refs/heads/main/Day%2001%3A%20Introduction%20and%20print%20function/Assignment", "solutionUrl": "https://raw.githubusercontent.com/shivamnamdev/learn-python-step-by-step/refs/heads/main/Day%2001%3A%20Introduction%20and%20print%20function/Solution.py" } },
      { "id": "bpjcslHyYEA", "title": "Variables, Inputs & Operators" }
    ] },
    { "title": "Module 2: Resources", "lessons": [
      { "id": "doc-cheatsheet", "title": "Cheatsheet", "resources": [ { "title": "Git Cheatsheet", "url": "https://s3.ap-south-1.amazonaws.com/git-course-content.shivamnamdev.com/Git+Cheatsheet.pdf", "type": "PDF" } ] }
    ] }
  ]
}
```
`GET /curriculum/demo-python-b1` shows `modules` (working copy), `published` (null until you publish) and `hasUnpublishedChanges`. The module ids (`m-xxxxxxxx`) are generated; copy them from the answer.

- `POST /curriculum/demo-python-b1/modules`: `{ "title": "Advanced", "advanced": true, "position": 0 }`
- `PATCH /curriculum/demo-python-b1/modules/{moduleId}`: `{ "title": "Renamed" }`
- `POST /curriculum/demo-python-b1/modules/reorder`: `{ "moduleIds": ["m-bbbbbbbb", "m-aaaaaaaa"] }` (every id exactly once)
- `POST /curriculum/demo-python-b1/modules/{moduleId}/lessons`: `{ "id": "TXRqDxL0Ob0", "title": "Modules", "position": 1 }`
- `PATCH /curriculum/demo-python-b1/lessons/OkK3E7ApZ4Q`: `{ "title": "New title", "assignment": null }` (null removes the assignment)
- `POST /curriculum/demo-python-b1/lessons/reorder`: `{ "layout": [ { "moduleId": "m-aaaaaaaa", "lessonIds": ["bpjcslHyYEA"] }, { "moduleId": "m-bbbbbbbb", "lessonIds": ["OkK3E7ApZ4Q", "doc-cheatsheet"] } ] }` (every module and every lesson exactly once; lessons can change module)
- `POST /curriculum/demo-python-b1/publish`, then change something, then `POST .../discard` to go back to the published copy.
- `DELETE /curriculum/demo-python-b1/lessons/{lessonId}` and `.../modules/{moduleId}`.

Must be refused: a lesson id used twice (400); an `http` or foreign `rawUrl` (400); `"isExam": true` on any assignment (400, read-only); publishing an empty curriculum (422); deleting a lesson learners have progress on (422); a reorder that misses an id (400, nothing changes).

## 8. Import today's curricula (owner only, one-off)

`POST /import/curriculum` copies `data/learning-content.ts` into the tables. **Always dry-run first** (the default) and read `dropped`.
```json
{ }
```
Apply one course:
```json
{ "cohorts": ["git-beginner-batch-1"], "apply": true }
```
Apply all three (`python-beginners`, `python-beginners-batch-2`, `git-beginner-batch-1`): `{ "apply": true }`.

### Courses and cohorts

`POST /import/catalog` copies the courses and cohorts of `data/courses.ts` (the four sold cohorts), published. Dry run first, read the report, then `{ "apply": true }`. Add `"slugs": ["python-foundation"]` for one. The report names each course and cohort `create`, `unchanged` or `differs` and whether a private link is set (never the link).
Run it again: every course says `unchanged`. If someone edited a curriculum in the admin API, the import says `differs` and leaves it; `{ "apply": true, "overwrite": true }` replaces it with the files.
Imported curricula are published. An API key cannot run it (403), only the signed-in owner.

## 9. Banners, settings, e-mail templates (phase 3, slice 3a)

Banner text is **plain text** (no `<` or `>`). The link is `https://…` or a path such as `/courses`. `POST /banners`:
```json
{ "slug": "demo-diwali", "purpose": "offer", "message": "Diwali offer: 20% off every batch until Sunday", "placement": "courses",
  "ctaLabel": "See batches", "ctaUrl": "/courses", "style": "urgent", "priority": 10,
  "audience": { "kind": "visitors" }, "startsAt": "2026-11-10T00:00:00Z", "endsAt": "2026-11-16T23:59:59Z", "countdownTo": "2026-11-16T23:59:59Z" }
```
- `purpose`: announcement, offer, course-promo, learner-notice, maintenance. `placement`: site-top, courses, course-page, learning, dashboard. `style`: info, urgent, success, warning.
- `audience`: `{ "kind": "all" | "visitors" | "learners" }`, `{ "kind": "cohort", "cohortSlug": "demo-python-b1" }` (the cohort must exist), `{ "kind": "plan", "planId": "personal" }`.
- It starts as a draft. `POST /banners/demo-diwali/publish`, `/unpublish`, `/archive`, `/restore`. A published banner cannot be deleted.
- `PATCH /banners/demo-diwali` with `If-Match: <version>`: `{ "message": "New text", "ctaLabel": null, "ctaUrl": null }` (null removes the link; send both or neither).
- One banner per placement shows (the best `priority`), unless it has `"allowMultiple": true`; then every banner that allows several shows.

Settings (`GET /settings`, then `PUT /settings/{key}`; the first save of a key needs no `If-Match`, later saves do):
```json
{ "value": 100 }
```
Keys: `announcement-email-cap` (1 to 200, default 50), `daily-email-cap` (1 to 500, default 200), `support-phone` (`"+91 98765 43210"` or `null`), `support-email` (`"help@example.com"` or `null`). The announcement cap cannot be higher than the daily cap (422).

E-mail templates (`welcome`, `payment-receipt`, `free-enrolment`), `PUT /email-templates/welcome`:
```json
{ "subject": "Welcome to {{course}}", "body": "Hi {{name}},\n\nWelcome to **{{course}}**.\n\nOpen your dashboard: [My courses](https://shivamnamdev.com/dashboard)" }
```
Placeholders: `welcome` and `free-enrolment`: `{{name}}`, `{{course}}`; `payment-receipt`: also `{{amount}}`, `{{orderId}}`. Plain text only: blank line = new paragraph, `**bold**`, `[label](https://…)`. `POST /email-templates/welcome/preview` (empty body = the saved text) or `{ "subject": "…", "body": "…" }` shows the result with sample values; it sends and saves nothing.

Must be refused: HTML in a banner or template (banner 400; in a template it is shown as text); a `javascript:` or `//` link (400); a template placeholder the template does not have (400); `announcement-email-cap` above `daily-email-cap` (422); a banner for a cohort that does not exist (422); deleting a published banner (422).

Clean up: DELETE each demo banner after unpublishing it. Settings and templates cannot be deleted (they fall back to the built-in text only if you remove the row in Supabase).

## 10. Notifications (phase 3, slice 3b)

Needs the step 8 SQL. `POST /notifications` (it only creates the in-app notification; no e-mail leaves until you call send-email):
```json
{ "type": "announcement", "title": "Tonight's class moves to 9 pm", "body": "Hi all,\n\nTonight's live class starts at **9 pm** instead of 8 pm.", "link": "/dashboard",
  "channels": ["inbox", "email"], "target": { "kind": "cohort", "cohortSlug": "demo-python-b1" } }
```
- `type`: transactional, announcement, reminder (inbox and e-mail); progress, marketing, admin-alert (inbox only). The inbox is always on.
- `target`: `{ "kind": "all" }`, `{ "kind": "cohort", "cohortSlug": "…" }` (must exist), `{ "kind": "plan", "planId": "…" }`, `{ "kind": "user", "userId": "user_…" }`. An admin alert uses `{ "kind": "admins" }` and only it can.
- `publishAt` (default now) can be in the future for an inbox-only notification; `expiresAt` must be after it. A notification with `email` cannot be scheduled.
- `GET /notifications?status=live|scheduled|expired&q=…`, `GET /notifications/{id}` (shows `readCount`), `DELETE /notifications/{id}`.
- `GET /notifications/{id}/recipients`: how many people it reaches and a sample of at most 5.
- `POST /notifications/{id}/send-email` (owner only, no body): sends now, once. Refused (422) above `announcement-email-cap` (default 50) or when today's `daily-email-cap` would pass; a second call is 409. **Run it only on a test cohort with your own test accounts.** Answer: `{ "sent": 2, "failed": 0, "skipped": 0, "notification": { … } }`.

Must be refused: HTML in the title (400); marketing or progress with `email` (422); a scheduled notification with `email` (422); a cohort that does not exist (422); `recipients` in the body (400); an admin key calling send-email (403).

## 10b. Mail (the admin Mail screen)

Owner session only: no API key can call these (403). Needs the step 8 SQL. None of them is run from CI with a real send.

- `POST /mail/recipients` with `{ "target": { "kind": "all" } }` answers `{ count, sample (at most 5, empty for "all"), sampleSize, caps: { announcement, daily }, blocker }`. Changes nothing.
- `POST /mail/test` with `{ "title", "body", "link"? }` sends one e-mail, subject prefixed "[Test]", to your own address only. Records nothing. There is no address field (400 if you add one).
- `POST /mail/send` with `{ "requestId": "<new uuid per click>", "title", "body", "link"?, "target", "expectedCount" }` sends now, once per `requestId`. `expectedCount` must equal the count at send time (else 409). Refused (422) above `announcement-email-cap` or when today's `daily-email-cap` would pass; a repeated `requestId` is 409. Answer: `{ "sent", "failed", "skipped", "id" }`. The record is an already expired notification, so nothing reaches a bell. **Run it only on a test cohort with your own test accounts.**
- `GET /mail/history` lists the last 25 mails sent (subject, target, count, time), never the people.

Must be refused: an `admins` target (400); a bad `requestId` (400); a line break or HTML in the title (400); a recipients or `to` field (400); an unknown cohort (422); a changed count (409); any API key (403).

## 11. Enrolments, reports and exports (phase 3, slice 3c)

No SQL. Enrol a signed-up learner (offline payment, scholarship): `POST /enrolments`
```json
{ "cohortSlug": "demo-python-b1", "email": "learner@example.com" }
```
Send `userId` (a Clerk id, `user_…`) instead of `email`, never both. Optional `planId` (a plan of that cohort; needs the `user_enrollments.plan_id` column, a clear 422 where it is missing). Already enrolled is 409.
- `GET /enrolments?cohortSlug=…&userId=…&q=…` newest first, page with `cursor`.
- `DELETE /enrolments/{id}`: removes an enrolment **this API granted**. Anything else (paid, coupon, older manual) is 409 unless you add `?force=true` while signed in as the owner (an admin key gets 403). Progress is kept.
- `GET /reports/enrolments-per-cohort`, `/reports/signups-per-day?days=30`, `/reports/coupon-usage`: counts only.
- `GET /exports/enrolments.csv`, `/exports/learners.csv`: owner or admin key; every export is audited; a text cell that starts with `=`, `+`, `-` or `@` is prefixed with `'`.

Must be refused: both `userId` and `email` (400); an unknown cohort (422); a plan the cohort does not have (400); a second enrolment (409); removing a paid enrolment without `force` (409); `force` from an admin key (403); a staff key exporting or enrolling (403); `days=0` (400).

