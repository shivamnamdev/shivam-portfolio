// lib/adminUi/mail.ts
// Pure helpers behind the Mail screen: the form, early hints, and the request bodies. The server decides every rule (lib/adminApi/mail.ts);
// the unit tests run the same inputs through the server's own shapes, so these hints cannot disagree with it.
import { isSlug } from "./forms";
import { linkProblem, plainTextProblem } from "./engagement";

export type MailTargetKind = "all" | "cohort" | "plan" | "user";
export const MAIL_TARGET_LABEL: Record<MailTargetKind, string> = { all: "Everyone", cohort: "Learners of one cohort", plan: "Learners on one plan", user: "One learner" };
export type MailTarget = { kind: "all" } | { kind: "cohort"; cohortSlug: string } | { kind: "plan"; planId: string } | { kind: "user"; userId: string };
export type MailForm = { targetKind: MailTargetKind; targetValue: string; title: string; body: string; link: string };
export const emptyMailForm = (): MailForm => ({ targetKind: "all", targetValue: "", title: "", body: "", link: "" });

export function mailTargetFromForm(f: Pick<MailForm, "targetKind" | "targetValue">): MailTarget {
  const v = f.targetValue.trim();
  return f.targetKind === "cohort" ? { kind: "cohort", cohortSlug: v } : f.targetKind === "plan" ? { kind: "plan", planId: v } : f.targetKind === "user" ? { kind: "user", userId: v } : { kind: "all" };
}
export const mailTargetText = (t: MailTarget): string =>
  t.kind === "cohort" ? `Cohort ${t.cohortSlug}` : t.kind === "plan" ? `Plan ${t.planId}` : t.kind === "user" ? `Learner ${t.userId}` : MAIL_TARGET_LABEL.all;

// Hints shown before anything is sent; the Check button stays off until the list is empty.
export function mailProblems(f: MailForm): string[] {
  const out: string[] = [];
  const t = plainTextProblem(f.title, 120, "The subject"); if (t) out.push(t);
  if (!f.body.trim()) out.push("The message is required");
  else if (f.body.length > 2000) out.push("The message must be at most 2000 characters");
  else if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(f.body)) out.push("The message contains control characters");
  const link = linkProblem(f.link); if (link) out.push(link);
  if (f.targetKind === "cohort" && !isSlug(f.targetValue.trim())) out.push("Choose the cohort");
  if (f.targetKind === "plan" && !isSlug(f.targetValue.trim())) out.push("Enter the plan id");
  if (f.targetKind === "user" && !/^user_[A-Za-z0-9]+$/.test(f.targetValue.trim())) out.push("Enter the learner's Clerk user id (user_...)");
  return out;
}

const content = (f: MailForm) => ({ title: f.title.trim(), body: f.body.replace(/\r\n/g, "\n"), ...(f.link.trim() ? { link: f.link.trim() } : {}) });
export const mailTestBody = (f: MailForm) => content(f);
export const mailRecipientsBody = (f: MailForm) => ({ target: mailTargetFromForm(f) });
// requestId is new for every click on "Send e-mail now" (a repeat of the same id is refused by the server); expectedCount is the count the owner saw.
export const mailSendBody = (f: MailForm, requestId: string, expectedCount: number) => ({ requestId, ...content(f), target: mailTargetFromForm(f), expectedCount });

// A line of the history table.
export const mailHistoryText = (n: { emailRecipients: number | null; emailSentAt: string | null }): string =>
  n.emailSentAt ? `Sent to ${n.emailRecipients ?? 0} on ${n.emailSentAt.slice(0, 10)}` : "Not sent";
