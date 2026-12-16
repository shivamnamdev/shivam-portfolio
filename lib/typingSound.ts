// Keystroke timing for the home intro (SCP-163): the headline is "typed" across a stretch of the scroll progress, one click per character.
export const TYPE_FROM = 0.04;
export const TYPE_TO = 0.54;
// Fastest the clicks may come, so a flick of the trackpad sounds like typing and not like static.
export const MIN_GAP_MS = 55;

export function typedChars(progress: number, total: number): number {
  const share = (progress - TYPE_FROM) / (TYPE_TO - TYPE_FROM);
  return Math.floor(Math.min(1, Math.max(0, share)) * total);
}

/** A click is due when a new character was typed (scrolling forward) and the last click is far enough back. */
export function keystrokeDue(prevChars: number, chars: number, now: number, lastAt: number): boolean {
  return chars > prevChars && now - lastAt >= MIN_GAP_MS;
}
