import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { ApiError, handle, ok, unprocessable } from "@/lib/adminApi/envelope";
import { limitWrites } from "@/lib/adminApi/request";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { mailTestShape, renderMail, testAddress } from "@/lib/adminApi/mail";
import { requireMailConfig, sendAll } from "@/lib/adminApi/notificationStore";
import { refsForIds } from "@/lib/adminApi/learners";
import { effective, savedSettings } from "@/lib/adminApi/engagementStore";
import { rateLimitTake } from "@/lib/rateLimit";
import { writeAudit } from "@/lib/adminApi/audit";

// A test mail: one e-mail to the signed-in owner's own address (never an address from the request). Records nothing, uses up no "once" rule, draws 1 from the day's budget.
export async function POST(req: NextRequest) {
  return handle(async () => {
    const actor = await authorize(req, "notifications:send");
    await limitWrites(actor);
    const input = parseObject(await readBody(req), mailTestShape);
    requireMailConfig();
    const owner = (await refsForIds([actor.id]))[0];
    const address = testAddress(owner);
    const daily = effective((await savedSettings()).values)["daily-email-cap"] as number;
    const budget = await rateLimitTake("send-email:all", 86400, 1, daily);
    if (budget === "denied") throw unprocessable(`Today's e-mail limit of ${daily} is used up. Try tomorrow or raise daily-email-cap in Settings`);
    if (budget === "unavailable") throw new ApiError(503, "limit_unavailable", "The e-mail limit counter is not reachable, so nothing was sent");
    const mail = renderMail(input);
    const { sent } = await sendAll([{ ...owner, email: address }], { ...mail, subject: `[Test] ${mail.subject}` });
    await writeAudit({ actor, action: "send-mail-test", resource: "mail", resourceId: actor.id, after: { sent } });
    if (sent === 0) throw new ApiError(502, "send_failed", "The test e-mail could not be sent");
    return ok({ sent: 1, to: "owner" });
  });
}
