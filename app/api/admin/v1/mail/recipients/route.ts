import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { handle, ok } from "@/lib/adminApi/envelope";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { mailBlocker, mailRecipientsShape } from "@/lib/adminApi/mail";
import { countRecipients, sampleRecipients } from "@/lib/adminApi/notificationStore";
import { SAMPLE_SIZE } from "@/lib/adminApi/notifications";
import { effective, savedSettings } from "@/lib/adminApi/engagementStore";

// Who a mail would reach: a count, a sample of at most 5 and the two limits. Changes nothing, sends nothing. Owner only (it shows addresses).
export async function POST(req: NextRequest) {
  return handle(async () => {
    await authorize(req, "notifications:send");
    const { target } = parseObject(await readBody(req), mailRecipientsShape);
    const { values } = await savedSettings();
    const limits = effective(values);
    const cap = limits["announcement-email-cap"] as number;
    const daily = limits["daily-email-cap"] as number;
    const [count, sample] = await Promise.all([countRecipients(target), target.kind === "all" ? Promise.resolve([]) : sampleRecipients(target)]);
    return ok({ target, count, sample: sample.slice(0, SAMPLE_SIZE).map((p) => ({ name: p.name, email: p.email })), sampleSize: SAMPLE_SIZE, caps: { announcement: cap, daily }, blocker: mailBlocker(count, cap, daily) });
  });
}
