import { NextRequest, NextResponse } from "next/server";
import { orderIdFromEvent, verifyWebhookSignature } from "@/lib/razorpayWebhook";
import { settleOrder } from "@/lib/settleOrder";
import { settleOrderDeps } from "@/lib/settleOrderDeps";

// SCP-169: Razorpay tells the server a payment was taken, so a learner who paid is enrolled even when their
// browser never reached /api/verify-payment. Public path (lib/routeAccess.ts): the signature is the check, not a session.
// The course, buyer and coupon come from the order's notes written by /api/create-order, never from the event.
export async function POST(req: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("Razorpay webhook: RAZORPAY_WEBHOOK_SECRET is not set");   // fail closed: nobody is enrolled
    return NextResponse.json({ ok: false, error: "Webhook is not configured" }, { status: 500 });
  }

  const rawBody = await req.text();   // the signature covers the raw bytes, so the body is read as text first
  if (!verifyWebhookSignature(rawBody, req.headers.get("x-razorpay-signature"), secret)) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "Unreadable body" }, { status: 400 });
  }

  const orderId = orderIdFromEvent(event);
  if (!orderId) return NextResponse.json({ ok: true, status: "ignored" });   // another event: acknowledged so Razorpay stops retrying

  try {
    const result = await settleOrder(orderId, settleOrderDeps(), { requirePaid: true });
    // A 4xx outcome (unknown order, unpaid, no course details) cannot improve on a retry: acknowledge it.
    if (!result.ok) return NextResponse.json({ ok: true, status: "ignored", reason: result.error });
    return NextResponse.json({ ok: true, status: result.status });
  } catch (error) {
    console.error("Razorpay webhook error:", error);   // Razorpay or the database failed: 500 makes Razorpay retry, which is safe (idempotent)
    return NextResponse.json({ ok: false, error: "Server error" }, { status: 500 });
  }
}
