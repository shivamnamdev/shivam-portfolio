import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { handle, ok } from "@/lib/adminApi/envelope";
import { listSentMails } from "@/lib/adminApi/notificationStore";

// The last 25 mails that were sent: subject, who, how many and when. Never the people.
export async function GET(req: NextRequest) {
  return handle(async () => {
    await authorize(req, "notifications:send");
    const items = await listSentMails(25);
    return ok({ items: items.map((n) => ({ id: n.id, title: n.title, target: n.target, emailSentAt: n.emailSentAt, emailRecipients: n.emailRecipients })) });
  });
}
