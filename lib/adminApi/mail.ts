// lib/adminApi/mail.ts
// The Mail screen: one e-mail, written once, sent to everyone, a cohort, a plan or one learner (docs/architecture/admin-mail.md).
// Pure rules, unit-tested (tests/unit/admin-api-mail.spec.ts); the database and Gmail side reuse notificationStore.ts.
// M2 once (request id), M3 what the owner saw is what is sent, M4 limits, M6 test mail to the owner only, M7 safe text, M8 footer.
import { conflict, unprocessable } from "./envelope";
import { ctaLink, plainText } from "./banners";
import { renderPlain } from "./emailTemplates";
import { buildNotification, messageBody, target, type NewNotification, type Target } from "./notifications";
import { int, optional, type Check } from "./validate";
import { SITE_URL } from "../siteUrl";

export type MailTarget = Exclude<Target, { kind: "admins" }>;

const ok = <T,>(value: T) => ({ ok: true as const, value });
const no = (message: string) => ({ ok: false as const, message });

// The same targets as a notification, except "admins" (an admin alert is not a mail to learners).
const mailTarget: Check<MailTarget> = (v) => {
  const r = target(v);
  if (!r.ok) return r;
  return r.value.kind === "admins" ? no("kind admins is not allowed for a mail") : ok(r.value as MailTarget);
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requestId: Check<string> = (v) => (typeof v === "string" && UUID.test(v) ? ok(v.toLowerCase()) : no("must be a uuid"));

export const mailRecipientsShape = { target: mailTarget };
export const mailTestShape = { title: plainText(120), body: messageBody, link: optional(ctaLink) };
export const mailSendShape = { requestId, title: plainText(120), body: messageBody, link: optional(ctaLink), target: mailTarget, expectedCount: int({ min: 1, max: 100000 }) };

// M8: the last line of every mail.
export const MAIL_FOOTER = "You get this because you have an account at academy.shivamnamdev.com.";

// The key that makes a send happen once per click (M2): taken from the rate counter with a limit of 1.
export const mailRequestKey = (id: string): string => `mail-request:${id.toLowerCase()}`;

// The record of a sent mail is a notification that is already expired when it is created, so it can never reach a learner's bell (section 4 of the Blueprint).
// A mail is e-mail only: the inbox channel is the table's rule, the "expired" dates are what keep it out of the bell.
export function mailRecord(i: { title: string; body: string; link?: string; target: MailTarget }, now: Date): NewNotification {
  return buildNotification({
    type: "announcement", title: i.title, body: i.body, link: i.link, channels: ["inbox", "email"], target: i.target,
    publishAt: new Date(now.getTime() - 2000).toISOString(), expiresAt: new Date(now.getTime() - 1000).toISOString(),
  }, now);
}

// M3 and M4: what the owner saw is what is sent, somebody is reached, and the announcement limit holds.
export function checkMailSend(count: number, expectedCount: number, announcementCap: number): void {
  if (count !== expectedCount) throw conflict(`The audience changed: it was ${expectedCount} people when you checked and is ${count} now. Check the recipients again`);
  if (count < 1) throw unprocessable("There is nobody to e-mail for this target");
  if (count > announcementCap) throw unprocessable(`This would e-mail ${count} people; the limit for one announcement is ${announcementCap}. Narrow the target or raise announcement-email-cap in Settings`);
}

// The blocker shown in the dialog before anything is sent (null = nothing in the way).
export function mailBlocker(count: number, cap: number, daily: number): string | null {
  if (count < 1) return "There is nobody to e-mail for this target.";
  if (count > cap) return `This would e-mail ${count} people; the limit for one announcement is ${cap}. Narrow the target or raise the limit in Settings.`;
  if (count > daily) return `This would pass the whole day's limit of ${daily}. Raise the daily limit in Settings.`;
  return null;
}

// M7 and M8: the subject is one line, the text is escaped, the link goes after the text and the footer is last.
export function renderMail(m: { title: string; body: string; link?: string | null }): { subject: string; text: string; html: string } {
  const link = m.link ? (m.link.startsWith("/") ? SITE_URL + m.link : m.link) : null;
  const text = `${m.body}${link ? `\n\n[Open on the site](${link})` : ""}\n\n${MAIL_FOOTER}`;
  return { subject: m.title.replace(/[\r\n\u0000-\u001f\u007f]+/g, " ").trim(), ...renderPlain(text) };
}

// M6: a test mail goes to the signed-in owner's own address and nowhere else.
export function testAddress(owner: { email: string | null } | undefined): string {
  if (!owner?.email) throw unprocessable("Your account has no e-mail address to send the test to");
  return owner.email;
}
