// lib/labs/solutionPoints.ts
// Who may open a lab solution, and what it costs (docs/architecture/labs-open-and-solution-points.md):
// after the learner's own saved submission, 2 solutions per track are free; after that a solution costs SOLUTION_PRICE points,
// paid from course XP + lab points - points already spent. A solution once opened stays opened. Pure: tests/unit/labs-solution-points.spec.ts.
// The spend itself is the database function lab_unlock_solution (docs/testing/sql/step12-lab-solution-unlocks.sql).

export const FREE_SOLUTIONS_PER_TRACK = 2;
export const SOLUTION_PRICE = 30;

export type SolutionAccess =
  | { state: "signed-out" }
  | { state: "submit-first" }
  | { state: "unavailable" }                              // SQL step 12 not run yet: nothing opens, nothing is charged
  | { state: "unlocked" }                                 // already opened: shown, never charged again
  | { state: "free"; freeLeft: number }                   // opening uses one of the track's free solutions
  | { state: "buy"; price: number; balance: number }      // enough points
  | { state: "short"; price: number; balance: number };   // not enough points

export type AccessInput = { signedIn: boolean; submitted: boolean; available: boolean; unlocked: boolean; freeUsedInTrack: number; balance: number };

const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export function solutionAccess(i: AccessInput): SolutionAccess {
  if (!i.signedIn) return { state: "signed-out" };
  if (!i.available) return { state: "unavailable" };
  if (i.unlocked) return { state: "unlocked" };
  if (!i.submitted) return { state: "submit-first" };
  const used = whole(i.freeUsedInTrack);
  if (used < FREE_SOLUTIONS_PER_TRACK) return { state: "free", freeLeft: FREE_SOLUTIONS_PER_TRACK - used };
  const balance = whole(i.balance);
  return balance >= SOLUTION_PRICE ? { state: "buy", price: SOLUTION_PRICE, balance } : { state: "short", price: SOLUTION_PRICE, balance };
}

// Points earned: course XP plus the best score of every lab challenge. Negative or junk values count as 0.
export const pointsEarned = (courseXp: number, labBest: number[]): number => whole(courseXp) + labBest.reduce((s, b) => s + whole(b), 0);

// Balance = earned - spent, never below 0.
export const pointsBalance = (courseXp: number, labBest: number[], spent: number[]): number =>
  Math.max(0, pointsEarned(courseXp, labBest) - spent.reduce((s, c) => s + whole(c), 0));

// What lab_unlock_solution answered. Anything else (a changed function, junk) is treated as an error, never as an unlock.
export type UnlockOutcome = { ok: true; cost: number; already: boolean } | { ok: false; balance: number } | { ok: false; error: true };
export function unlockOutcome(data: unknown): UnlockOutcome {
  const d = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  if (d?.unlocked === true && Number.isInteger(d.cost) && (d.cost as number) >= 0) return { ok: true, cost: d.cost as number, already: d.already === true };
  if (d?.refused === "points" && typeof d.balance === "number") return { ok: false, balance: Math.max(0, Math.floor(d.balance)) };
  return { ok: false, error: true };
}

// The Solution tab's words for each state.
export function accessMessage(a: SolutionAccess): string {
  switch (a.state) {
    case "signed-out": return "Sign in, then submit your own answer, to open the solution.";
    case "submit-first": return "Submit your own answer first, then the solution opens.";
    case "unavailable": return "Solutions are not available yet.";
    case "unlocked": return "";
    case "free": return `Free: ${a.freeLeft} of ${FREE_SOLUTIONS_PER_TRACK} free solutions left in this track.`;
    case "buy": return `This solution costs ${a.price} points. You have ${a.balance}.`;
    case "short": return `You need ${a.price} points, you have ${a.balance}. Earn points by solving labs or watching course videos.`;
  }
}
