# Admin portal: Mail screen (Blueprint, approved)

Status: **APPROVED by the owner on 2026-12-31 with all four recommendations** (record in `notifications`, footer, test button, limits raised in Settings). Built in slices M1 to M3. Jira ticket: to be created (the Jira token was rejected, 401, on 2026-12-31).

## 1. The five answers (CONSTITUTION section 3)

1. **North star.** The owner opens **Mail** in the admin portal, writes a subject and a message, picks who gets it, sees how many people that is, and sends one e-mail to each of them, once.
2. **Integrations.** Clerk (to list people), Supabase (enrolments, notifications table), Gmail through nodemailer (already configured: `GMAIL_USER`, `GMAIL_APP_PASSWORD`). No new env var, no new package, no SQL.
3. **Source of truth.** People: Clerk (everyone) or `user_enrollments` (cohort or plan). Limits: the two settings `announcement-email-cap` (default 50, max 200) and `daily-email-cap` (default 200, max 500). The record of a sent mail: see section 4.
4. **Delivery payload.** One plain e-mail per person (never a shared To or Bcc), sent from "Shivam Academy". Subject = title, body = plain text with `**bold**` and `[label](https://link)`, escaped before it is shown or mailed (the same renderer as notifications).
5. **Behavioral rules.** Section 5.

## 2. What it adds to Notifications

Today an e-mail can only go out as the second step of a notification: the message also lands in every learner's bell, and the limit and once-only checks sit on that record. The owner chose (2026-12-31) a **dedicated screen, e-mail only**: no bell message, one step, audience under 200 people.

Out of scope (each would be its own Blueprint): scheduling for later, saved drafts, attachments, HTML, an unsubscribe list or consent tracking, a batching queue for more than 200 people, a different mail provider.

## 3. Data shapes

```ts
type MailTarget =
  | { kind: "all" }
  | { kind: "cohort"; cohortSlug: string }
  | { kind: "plan"; planId: string }
  | { kind: "user"; userId: string };          // same as notifications, minus "admins"

// POST /api/admin/v1/mail/recipients  (owner only, changes nothing)
type RecipientsIn  = { target: MailTarget };
type RecipientsOut = { target: MailTarget; count: number; sample: { name: string; email: string | null }[]; sampleSize: 5;
                       caps: { announcement: number; daily: number }; blocker: string | null };

// POST /api/admin/v1/mail/send  (owner only)
type SendIn  = { requestId: string;            // a fresh uuid per click on "Send"; a repeat is refused
                 title: string; body: string; link?: string; target: MailTarget;
                 expectedCount: number };      // the count the owner saw; the send is refused if it changed
type SendOut = { sent: number; failed: number; skipped: number; id: string };

// POST /api/admin/v1/mail/test  (owner only): one e-mail to the signed-in owner's own address
type TestIn  = { title: string; body: string; link?: string };
type TestOut = { sent: 1; to: "owner" };
```

Errors use the existing envelope (400 invalid field, 403 not the owner, 409 repeat, 422 limit or nobody to mail, 502 nothing could be sent, 503 limit counter unreachable).

## 4. Where a sent mail is recorded (decision 1)

**Recommended, no SQL:** a sent mail is stored as a row in the existing `notifications` table, type `announcement`, channels `inbox` and `email`, **published and expired in the same second** so it never reaches a learner's bell (`learnerVisible` is false for an expired item). That row gives, for free, the once-only claim (`claimEmail`), the recipient count, the audit trail and a history. The Mail screen's history lists notifications whose e-mail was sent, labelled "E-mail sent to N people on DATE".

Alternative: a new table `mail_sends` (SQL step 13 that you would run on QA and production). Cleaner naming, more work, and one more thing to run by hand. Pick this only if you do not want mails to appear in the Notifications list.

## 5. Rules

- **M1 Owner only.** Permission `notifications:send`; API keys (admin or staff) are refused, as for notification e-mail today.
- **M2 Once.** A `requestId` is taken from the daily-budget counter (`rateLimitTake("mail-request:<id>", 86400, 1, 1)`): a double click or a retry cannot send twice. The record row is also claimed once (`claimEmail`).
- **M3 What you saw is what is sent.** `expectedCount` must equal the count at send time, otherwise 409 and nothing is sent.
- **M4 Limits.** The count must be at least 1 and at most the announcement cap; the daily budget is drawn for the whole count first (the contact form shares it). A refusal names the setting to change. Nothing is sent when the counter is unreachable.
- **M5 One e-mail per address.** People without an address and repeats are skipped and counted.
- **M6 Test mail.** `/mail/test` sends one e-mail to the owner's own primary address only (never to a body-supplied address), draws 1 from the daily budget, records nothing and does not use up the once rule.
- **M7 Safe text.** Title is one line (no line breaks, so no header injection), body is escaped, links must be https or a site path.
- **M8 Footer** (decision 2). Every mail ends with one line: "You get this because you have an account at academy.shivamnamdev.com."
- **M9 Audit.** Every send writes an audit entry (action `send-mail`, counts only, never addresses). Failures are logged without addresses.
- **M10 Nothing leaves silently.** The send button stays disabled until "I checked the recipients" is ticked, as in the notification dialog.

## 6. Screen

New menu entry **Mail** in the Engagement group (after Notifications). One page:

1. Fields: Who gets it (everyone, one cohort, one plan, one learner), Subject, Message, Link (optional).
2. **Send me a test** (calls `/mail/test`).
3. **Check recipients** opens the dialog: count, the two limits, a sample of 5, any blocker with a link to Settings, the tick box, **Send e-mail now**.
4. After sending: "Sent N, failed N, skipped N".
5. History table: subject, who, how many, date.

Same dark theme, `components/admin/ui`, and the dialog pattern of `SendEmailDialog`.

## 7. Slices, each with unit tests before the next starts (CONSTITUTION section 7)

| Slice | What | Tests |
|---|---|---|
| M1 | `lib/adminApi/mail.ts`: shapes, `buildMail` (record row that never shows in the bell), `checkMailSend` (count, cap, `expectedCount`), footer, test-mail target = owner | `tests/unit/admin-api-mail.spec.ts` (MAIL-UNIT-001..): happy path, boundaries (count 0, equal to cap, cap + 1), refusals (changed count, repeat id, keys, bad target, line breaks in the title), record is not learner-visible |
| M2 | Routes `mail/recipients`, `mail/send`, `mail/test`, history through the existing notifications list | API specs on QA for the refusals (no real e-mail is sent in CI) |
| M3 | Screen, nav entry, `lib/adminUi/mail.ts` form rules | UI unit tests; run on the dev server and show you the screen (CONSTITUTION section 8) |
| Docs | PRD 17 (admin API) and `docs/testing` registry updated in the same change; CONSTITUTION log line | |

No SQL, no new package, no new env var. The first real send is yours: the test mail first, then the real one.

## 8. Decisions (answered 2026-12-31: all four as recommended)

1. Record a sent mail in `notifications` (recommended, no SQL) or in a new `mail_sends` table (SQL step 13)?
2. Add the one-line footer to every mail (recommended)? Wording is in M8.
3. Keep the "Send me a test" button (recommended)?
4. The audience is under 200: the limits live in **Settings**, and you raise them there before a bigger send. I do not plan to raise the built-in maximums (200 and 500).
