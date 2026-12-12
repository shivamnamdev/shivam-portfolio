// app/api/webhooks/clerk/route.ts
import { Webhook } from 'svix';
import { headers } from 'next/headers';
import { WebhookEvent } from '@clerk/nextjs/server';
import nodemailer from 'nodemailer';
import { savedMail } from '@/lib/catalog/engagement';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { escapeHtml } from '@/lib/escapeHtml';
import { SITE_URL } from "@/lib/siteUrl";

export async function POST(req: Request) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Please add CLERK_WEBHOOK_SECRET from Clerk Dashboard to .env or .env.local' }, { status: 500 });
  }

  const headerPayload = await headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return NextResponse.json({ error: 'Error occurred -- no svix headers' }, { status: 400 });
  }

  const payload = await req.json();
  const body = JSON.stringify(payload);

  const wh = new Webhook(WEBHOOK_SECRET);
  let evt: WebhookEvent;

  try {
    evt = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    }) as WebhookEvent;
  } catch (err) {
    console.error('Error verifying webhook:', err);
    return NextResponse.json({ error: 'Error verifying' }, { status: 400 });
  }

  // If a NEW USER just signed up!
  if (evt.type === 'user.created') {
    const { id, first_name, last_name, email_addresses } = evt.data;
    
    // SCP-68: a user.created without an e-mail list is handled like one without an address.
    const email = email_addresses?.[0]?.email_address;
    const firstName = first_name || "Student";
    const fullName = `${first_name || ''} ${last_name || ''}`.trim() || "A New Student";

    // Log the signup to Supabase so it appears in the Admin Bell.
    // SCP-67: Clerk retries a delivery it thinks failed. The same signup (same type, e-mail and message) is logged and
    // announced once; a retry is acknowledged with 200 and does nothing. (Check-then-insert: two deliveries at the very
    // same moment could still both pass; a unique key on the log would be needed to close that.)
    const signupMessage = `New Account Created: ${fullName}`;
    const signupEmail = email || "No email";
    try {
      const { data: already } = await supabaseAdmin.from('admin_activity_log').select('id')
        .eq('type', 'signup').eq('user_email', signupEmail).eq('message', signupMessage).limit(1);
      if (already && already.length > 0) return NextResponse.json({ success: true }, { status: 200 });
      await supabaseAdmin.from('admin_activity_log').insert([{ type: 'signup', message: signupMessage, user_email: signupEmail }]);
    } catch (dbError) {
      console.error("Failed to log signup to Supabase:", dbError);
    }

    if (email && process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      try {
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
        });

        // A template saved in the admin portal replaces today's welcome mail (PORTAL_ENGAGEMENT=database and a saved 'welcome'); otherwise nothing changes.
        const customWelcome = await savedMail("welcome", { name: firstName, course: "Shivam Academy" });
        const studentMailOptions = customWelcome ? {
          from: `Shivam Academy <${process.env.GMAIL_USER}>`, to: email, subject: customWelcome.subject, text: customWelcome.text, html: customWelcome.html,
        } : {
          from: `Shivam Academy <${process.env.GMAIL_USER}>`,
          to: email,
          subject: `Welcome to Shivam Academy! 🚀`,
          html: `
            <div style="font-family: Arial, sans-serif; max-w: 600px; margin: 0 auto; color: #1c1917; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;">
              <div style="background-color: #f59e0b; padding: 40px 30px; text-align: center;">
                <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: 900;">Welcome to the Academy!</h1>
              </div>
              <div style="padding: 40px 30px; background-color: #fdfcf8;">
                <p style="font-size: 18px; margin-bottom: 20px;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>
                <p style="font-size: 16px; line-height: 1.6; margin-bottom: 30px;">
                  I am thrilled to see you join the platform. My goal is to help you achieve absolute Tech Mastery, step-by-step.
                </p>
                <p style="font-size: 16px; line-height: 1.6; margin-bottom: 30px;">
                  You can browse the available courses, and whenever you enroll, your Learning Dashboard will instantly unlock with your videos, interactive practice labs, and the AI code tutor.
                </p>
                <a href="${SITE_URL}/courses" style="display: inline-block; padding: 14px 28px; background-color: #d97706; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px; margin-bottom: 30px;">Browse Courses</a>
                <p style="font-size: 16px; color: #44403c;">Let's write some code!</p>
                <p style="font-size: 16px; color: #44403c; margin-top: 30px;">Best regards,<br/><strong style="color: #1c1917; font-size: 18px;">Shivam Namdev</strong></p>
              </div>
            </div>
          `,
        };

        const adminMailOptions = {
          from: `Academy Bot <${process.env.GMAIL_USER}>`,
          to: process.env.GMAIL_USER,
          subject: `🚨 NEW USER SIGNUP: ${fullName.replace(/[\r\n]+/g, ' ')}`,
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px;">
              <h2 style="color: #059669;">New Student Joined!</h2>
              <p><strong>Name:</strong> ${escapeHtml(fullName)}</p>
              <p><strong>Email:</strong> ${escapeHtml(email)}</p>
              <p><strong>Clerk ID:</strong> ${escapeHtml(id)}</p>
            </div>
          `,
        };

        await Promise.all([
          transporter.sendMail(studentMailOptions),
          transporter.sendMail(adminMailOptions)
        ]);

      } catch (err) {
        console.error("Failed to send welcome emails:", err);
      }
    }
  }

  return NextResponse.json({ success: true }, { status: 200 });
}