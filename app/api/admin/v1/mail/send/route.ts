import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { ApiError, conflict, handle, ok, unprocessable } from "@/lib/adminApi/envelope";
import { limitWrites } from "@/lib/adminApi/request";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { checkMailSend, mailRecord, mailRequestKey, mailSendShape, renderMail } from "@/lib/adminApi/mail";
import { claimEmail, countRecipients, deleteNotification, getNotification, insertNotification, recordEmail, releaseEmail, requireMailConfig, resolveRecipients, sendAll } from "@/lib/adminApi/notificationStore";
import { effective, savedSettings } from "@/lib/adminApi/engagementStore";
import { rateLimitTake } from "@/lib/rateLimit";
import { writeAudit } from "@/lib/adminApi/audit";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const maxDuration = 60;

// The Mail screen's send: explicit, immediate, once per request id. Owner only (permission notifications:send; no API key holds it).
export async function POST(req: NextRequest) {
  return handle(async () => {
    const actor = await authorize(req, "notifications:send");
    await limitWrites(actor);
    const input = parseObject(await readBody(req), mailSendShape);
    const { values } = await savedSettings();
    const limits = effective(values);
    const cap = limits["announcement-email-cap"] as number;
    const daily = limits["daily-email-cap"] as number;

    if (input.target.kind === "cohort") {   // a typo in the cohort would make the mail reach nobody
      const { data, error } = await supabaseAdmin.from("content_docs").select("key").eq("kind", "cohort").eq("key", input.target.cohortSlug).maybeSingle();
      if (error) throw error;
      if (!data) throw unprocessable(`cohort not found: ${input.target.cohortSlug}`);
    }
    const total = await countRecipients(input.target);
    checkMailSend(total, input.expectedCount, cap);          // cheap checks first, before anyone is looked up
    requireMailConfig();
    const seen = new Set<string>();
    const people = (await resolveRecipients(input.target, cap + 1)).filter((p) => {      // one e-mail per address; people with no address are skipped
      const e = p.email?.toLowerCase();
      if (!e || seen.has(e)) return false;
      seen.add(e);
      return true;
    });
    if (people.length < 1) throw unprocessable("Nobody in this target has an e-mail address");
    if (people.length > cap) throw unprocessable(`This would e-mail ${people.length} people; the limit for one announcement is ${cap}. Narrow the target or raise announcement-email-cap in Settings`);
    const skipped = Math.max(0, total - people.length);

    // M2: one send per request id. The counter fails closed, so a broken counter sends nothing.
    const first = await rateLimitTake(mailRequestKey(input.requestId), 86400, 1, 1);
    if (first === "denied") throw conflict("This mail was already sent (or is being sent). Check the history before sending again");
    if (first === "unavailable") throw new ApiError(503, "limit_unavailable", "The send counter is not reachable, so nothing was sent");
    const budget = await rateLimitTake("send-email:all", 86400, people.length, daily);   // the contact form and notification e-mail draw on the same daily budget
    if (budget === "denied") throw unprocessable(`This would pass today's e-mail limit of ${daily} (the contact form counts too). Try tomorrow or raise daily-email-cap in Settings`);
    if (budget === "unavailable") throw new ApiError(503, "limit_unavailable", "The e-mail limit counter is not reachable, so nothing was sent");

    const record = await insertNotification(mailRecord({ title: input.title, body: input.body, link: input.link, target: input.target }, new Date()), actor.id);
    if (!(await claimEmail(record.id))) throw conflict("The e-mail for this mail was already sent. It is sent once");
    const { sent, failed } = await sendAll(people, renderMail(input));
    if (sent === 0) { await releaseEmail(record.id); await deleteNotification(record.id); } else await recordEmail(record.id, sent);
    await writeAudit({ actor, action: "send-mail", resource: "mail", resourceId: record.id, before: { emailSentAt: null }, after: { sent, failed, skipped, recipients: people.length, target: input.target.kind } });
    if (sent === 0) throw new ApiError(502, "send_failed", "No e-mail could be sent. Nothing was recorded; use Send again to try with a new request");
    return ok({ sent, failed, skipped, id: (await getNotification(record.id)).id });
  });
}
