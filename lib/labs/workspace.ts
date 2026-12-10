// lib/labs/workspace.ts
// The challenge page's workspace (docs/architecture/labs-challenge-layout.md section 4): the width of the question panel set by the divider,
// and the previous and next question of a track for the ‹ › arrows. Pure: tested in tests/unit/labs-workspace.spec.ts.

// The question panel's share of the width, in percent.
export const SPLIT = { min: 25, max: 65, start: 40, step: 5 } as const;
export const SPLIT_KEY = "labs:split";

export function clampSplit(percent: number): number {
  if (!Number.isFinite(percent)) return SPLIT.start;
  return Math.min(SPLIT.max, Math.max(SPLIT.min, Math.round(percent * 10) / 10));
}

// Where the pointer is (clientX) inside the workspace that starts at `left` and is `width` wide.
export function splitFromPointer(x: number, left: number, width: number): number {
  if (!(width > 0)) return SPLIT.start;
  return clampSplit(((x - left) / width) * 100);
}

// A value read back from localStorage: anything that is not a plain number gives the start width.
export function readSplit(stored: string | null): number {
  if (stored === null || !/^\d{1,3}(\.\d+)?$/.test(stored.trim())) return SPLIT.start;
  return clampSplit(Number(stored));
}

// The divider's keys: arrows move by one step, Home and End go to the limits; any other key is not the divider's (null).
export function splitAfterKey(percent: number, key: string): number | null {
  if (key === "ArrowLeft") return clampSplit(percent - SPLIT.step);
  if (key === "ArrowRight") return clampSplit(percent + SPLIT.step);
  if (key === "Home") return SPLIT.min;
  if (key === "End") return SPLIT.max;
  return null;
}

// The questions before and after `slug` in the track's order; null at the ends, and both null for a slug the track does not hold.
export function neighbours(track: { challenges: { slug: string }[] } | null, slug: string): { prev: string | null; next: string | null } {
  const list = track?.challenges ?? [];
  const i = list.findIndex((c) => c.slug === slug);
  if (i < 0) return { prev: null, next: null };
  return { prev: i > 0 ? list[i - 1].slug : null, next: i + 1 < list.length ? list[i + 1].slug : null };
}

// SCP-147: the editor's text when the challenge is (re)loaded. The first time it is the learner's saved code, else the starter. After that the page
// keeps what the learner has, even when they emptied the editor: a reload (sign-in state known, a saved submit) must not refill the starter.
export function codeToShow(shown: boolean, current: string, saved: string | null, starter: string): string {
  return shown ? current : saved || starter;
}

