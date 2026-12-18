// lib/settleOrder.ts
// One code path that turns a PAID Razorpay order into an enrolment (SCP-169). Used by /api/verify-payment (the browser's call)
// and /api/webhooks/razorpay (Razorpay's own call), so the two can never drift apart.
// Pure: every side effect comes in through `deps` (wired in lib/settleOrderDeps.ts), so the rules are unit-tested.
// Idempotent: grantEnrollment answers created=false for an owned course, and then no coupon is spent and no mail is sent.

export type OrderLike = { amount: number | string; currency: string; status?: string; notes?: Record<string, string> | null };
export type Buyer = { name: string; email: string };
export type CourseInfo = { slug: string; title: string; plan: { id: string; name: string } | null };

export type SettleDeps = {
  fetchOrder(orderId: string): Promise<OrderLike>;              // throws { statusCode } like the Razorpay SDK
  getCourse(slug: string, planId: string): Promise<CourseInfo | null>;
  getBuyer(userId: string): Promise<Buyer | null>;
  grant(input: { userId: string; courseSlug: string; userName: string; userEmail: string; couponUsed: string | null; planId?: string; activityMessage: string }): Promise<{ created: boolean }>;
  spendCoupon(code: string | null, userId: string): Promise<void>;
  whatsappLink(courseSlug: string): Promise<string>;
  sendWelcome(args: { buyer: Buyer; course: CourseInfo; order: OrderLike; orderId: string; whatsappLink: string }): Promise<void>;
};

export type SettleOptions = {
  expectUserId?: string;   // verify-payment: the signed-in learner must own the order
  requirePaid?: boolean;   // webhook: the order must be paid at Razorpay before anyone is enrolled
};

export type SettleResult =
  | { ok: true; status: "enrolled" | "already"; whatsappLink: string }
  | { ok: false; httpStatus: number; error: string };

const fail = (httpStatus: number, error: string): SettleResult => ({ ok: false, httpStatus, error });

export async function settleOrder(orderId: string, deps: SettleDeps, options: SettleOptions = {}): Promise<SettleResult> {
  let order: OrderLike;
  try {
    order = await deps.fetchOrder(orderId);
  } catch (e) {
    // SCP-66: Razorpay answers 400/404 for an id it does not know. That is a bad request, not a server fault.
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 400 || status === 404) return fail(404, "Order not found");
    throw e;
  }

  if (options.requirePaid && order.status !== "paid") return fail(409, "Order is not paid");

  const notes = order.notes || {};
  if (!notes.courseSlug || !notes.userId) return fail(400, "Order is missing course details. Please contact support.");
  if (options.expectUserId !== undefined && notes.userId !== options.expectUserId) return fail(403, "This order belongs to a different account.");

  const course = await deps.getCourse(notes.courseSlug, notes.planId ?? "");
  if (!course) return fail(400, "Course not found");

  const buyer = await deps.getBuyer(notes.userId);
  const { created } = await deps.grant({
    userId: notes.userId,
    courseSlug: course.slug,
    userName: buyer?.name ?? "Student",
    userEmail: buyer?.email ?? "Unknown Email",
    couponUsed: notes.couponCode || null,
    planId: course.plan?.id,
    activityMessage: `New Paid Enrollment: ${course.title}${course.plan ? ` — ${course.plan.name}` : ""}`,
  });

  await deps.spendCoupon(created ? notes.couponCode || null : null, notes.userId);   // a repeated call (created = false) spends nothing twice
  const whatsappLink = await deps.whatsappLink(course.slug);

  if (created && buyer) {
    try {
      await deps.sendWelcome({ buyer, course, order, orderId, whatsappLink });
    } catch (err) {
      console.error("Failed to send welcome email:", err);   // the learner is enrolled; a mail failure never undoes that
    }
  }

  return { ok: true, status: created ? "enrolled" : "already", whatsappLink };
}
