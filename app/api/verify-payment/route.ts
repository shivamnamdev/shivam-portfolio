import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { auth } from "@clerk/nextjs/server";
import { settleOrder } from "@/lib/settleOrder";
import { settleOrderDeps } from "@/lib/settleOrderDeps";

function isValidSignature(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

    const { userId } = await auth();
    if (!userId) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

    const keyId = process.env.RAZORPAY_KEY_ID;
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !secret) throw new Error("Razorpay keys are missing");

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature ||
        !isValidSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, secret)) {
      return NextResponse.json({ success: false, error: "Invalid payment signature" }, { status: 400 });
    }

    // SCP-169: fetch the order, check it belongs to this learner, enrol, spend the coupon and send the welcome mail.
    // The same function runs from the Razorpay webhook, so whichever call arrives first enrols and the other changes nothing.
    const result = await settleOrder(razorpay_order_id, settleOrderDeps(), { expectUserId: userId });
    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: result.httpStatus });

    return NextResponse.json({ success: true, message: "Payment verified!", whatsappLink: result.whatsappLink });
  } catch (error) {
    console.error("Payment verification error:", error);
    return NextResponse.json({ success: false, error: "Server error" }, { status: 500 });
  }
}
