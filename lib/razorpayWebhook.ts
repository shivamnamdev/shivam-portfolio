// lib/razorpayWebhook.ts
// Pure helpers for the Razorpay webhook (SCP-169). No network, no database: unit-tested in tests/unit/razorpay-webhook.spec.ts.
import crypto from "crypto";

// Razorpay signs the RAW request body: X-Razorpay-Signature = hex HMAC-SHA256(body, webhook secret).
export function verifyWebhookSignature(rawBody: string, signature: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const HANDLED_EVENTS = ["order.paid", "payment.captured"];

type Entity = { id?: unknown; order_id?: unknown } | undefined;
type RazorpayEvent = { event?: unknown; payload?: { payment?: { entity?: Entity }; order?: { entity?: Entity } } };

// The order id of an event that means "money was taken", or null for every other event or shape.
export function orderIdFromEvent(event: unknown): string | null {
  const e = event as RazorpayEvent | null;
  if (!e || typeof e !== "object" || typeof e.event !== "string" || !HANDLED_EVENTS.includes(e.event)) return null;
  const fromPayment = e.payload?.payment?.entity?.order_id;
  const fromOrder = e.payload?.order?.entity?.id;
  const id = typeof fromPayment === "string" && fromPayment ? fromPayment : fromOrder;
  return typeof id === "string" && id ? id : null;
}
