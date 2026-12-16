// Server-only rule for /api/create-order: a learner who already owns the course must not get a payment order (SCP-160).
// The lookup is passed in so the rule can be unit-tested without a database.
export type OrderRefusal = { status: number; error: string };

export async function refuseIfEnrolled(lookup: () => Promise<boolean>): Promise<OrderRefusal | null> {
  let enrolled: boolean;
  try {
    enrolled = await lookup();
  } catch (e) {
    // No answer means no order: taking money we cannot rule out as a second payment is worse than asking to retry.
    console.error("create-order enrolment check failed:", e);
    return { status: 503, error: "We could not check your enrollment. Please try again in a moment." };
  }
  return enrolled ? { status: 409, error: "You are already enrolled in this course." } : null;
}
