// lib/settleOrderDeps.ts
// Server-only wiring for lib/settleOrder.ts: Razorpay, Clerk, Supabase and Gmail (SCP-169).
import Razorpay from "razorpay";
import nodemailer from "nodemailer";
import { clerkClient } from "@clerk/nextjs/server";
import { savedMail } from "@/lib/catalog/engagement";
import { grantEnrollment } from "@/lib/enrollments";
import { getDisplayName, getPrimaryEmail } from "@/lib/serverAuth";
import { escapeHtml } from "@/lib/escapeHtml";
import { formatPrice, toCurrencyCode } from "@/lib/pricing";
import { getSellable, settleCoupon } from "@/lib/catalog/commerce";
import { getLinks } from "@/lib/catalog/learning";
import { withRateLimitRetry } from "@/lib/razorpayRetry";
import { SITE_HOST, SITE_URL } from "@/lib/siteUrl";
import type { SettleDeps } from "@/lib/settleOrder";

export function settleOrderDeps(): SettleDeps {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) throw new Error("Razorpay keys are missing");
  const razorpay = new Razorpay({ key_id: keyId, key_secret: secret });

  return {
    // SCP-164: a 429 from Razorpay is retried a few times before it counts as a failure.
    fetchOrder: async (orderId) => (await withRateLimitRetry(() => razorpay.orders.fetch(orderId))) as never,

    getCourse: async (slug, planId) => {
      const { course } = await getSellable(slug);
      if (!course) return null;
      const plan = course.pricingPlans?.find((p) => p.id === planId) ?? null;
      return { slug: course.slug, title: course.title, plan: plan ? { id: plan.id, name: plan.name } : null };
    },

    getBuyer: async (userId) => {
      try {
        const user = await (await clerkClient()).users.getUser(userId);
        return { name: getDisplayName(user), email: getPrimaryEmail(user) || "Unknown Email" };
      } catch {
        return null;
      }
    },

    grant: (input) => grantEnrollment(input),
    spendCoupon: async (code, userId) => { await settleCoupon(code, userId, "used"); },
    whatsappLink: async (slug) => (await getLinks(slug)).whatsappLink || "#",

    sendWelcome: async ({ buyer, course, order, orderId, whatsappLink }) => {
      if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return;
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
      });
      const amountPaid = formatPrice(Number(order.amount) / 100, toCurrencyCode(order.currency));
      const { name: userName, email: userEmail } = buyer;
      const plan = course.plan;

      // A template saved in the admin portal replaces today's mail (PORTAL_ENGAGEMENT=database and a saved 'payment-receipt'); otherwise nothing changes.
      const custom = await savedMail("payment-receipt", { name: userName, course: course.title, amount: amountPaid, orderId });
      const mailOptions = custom ? {
        from: `Shivam Academy <${process.env.GMAIL_USER}>`, to: userEmail, bcc: process.env.GMAIL_USER, subject: custom.subject, text: custom.text, html: custom.html,
      } : {
        from: `Shivam Academy <${process.env.GMAIL_USER}>`,
        to: userEmail,
        bcc: process.env.GMAIL_USER,
        subject: `🎉 Welcome to ${course.title}! (Action Required)`,
        html: `
            <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; color: #1c1917; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;">
              <div style="background-color: #f59e0b; padding: 40px 30px; text-align: center;">
                <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 900;">Welcome to the Cohort! 🚀</h1>
              </div>
              <div style="padding: 40px 30px; background-color: #fdfcf8;">
                <p style="font-size: 18px; margin-bottom: 20px;">Hi <strong>${escapeHtml(userName)}</strong>,</p>
                <p style="font-size: 16px; line-height: 1.6; margin-bottom: 30px;">Thank you for enrolling in <strong>${escapeHtml(course.title)}</strong>${plan ? ` (${escapeHtml(plan.name)})` : ""}. Your payment was successful!</p>

                <div style="background-color: #ffffff; padding: 25px; border-radius: 12px; border: 1px solid #e5e7eb; margin-bottom: 30px;">
                  <h3 style="margin-top: 0; color: #1c1917; border-bottom: 1px solid #e5e7eb; padding-bottom: 10px; margin-bottom: 15px;">Transaction Receipt</h3>
                  <table style="width: 100%; font-size: 15px;">
                    <tr><td style="padding: 5px 0; color: #78716c;">Order ID:</td><td style="text-align: right; font-family: monospace;">${escapeHtml(orderId)}</td></tr>
                    <tr><td style="padding: 5px 0; color: #78716c;">Amount Paid:</td><td style="text-align: right; font-weight: bold;">${escapeHtml(amountPaid)}</td></tr>
                    <tr><td style="padding: 5px 0; color: #78716c;">Status:</td><td style="text-align: right; color: #10b981; font-weight: bold;">✔ PAID</td></tr>
                  </table>
                </div>

                <h3 style="color: #1c1917; margin-bottom: 15px;">Your Next Steps (Action Required):</h3>
                <ol style="font-size: 16px; line-height: 1.8; color: #44403c; padding-left: 20px; margin-bottom: 30px;">
                  <li>
                    <strong>Join the Private WhatsApp Group:</strong> This is where class announcements and links will be posted.<br/>
                    👉 <a href="${escapeHtml(whatsappLink)}" style="color: #d97706; font-weight: bold; text-decoration: underline;">Click here to join the WhatsApp Group</a>
                  </li>
                  <li>
                    <strong>Access Your Dashboard:</strong> Go to <a href="${SITE_URL}/learning" style="color: #d97706; font-weight: bold;">${SITE_HOST}/learning</a> to start!
                  </li>
                </ol>

                <p style="font-size: 16px; color: #44403c;">Let's write some code!</p>
              </div>
            </div>
          `,
      };
      await transporter.sendMail(mailOptions);
    },
  };
}
