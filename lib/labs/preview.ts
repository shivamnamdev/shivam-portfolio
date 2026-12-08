// lib/labs/preview.ts
// The admin's Labs learner preview (docs/architecture/labs-import-and-preview.md section 4): every track and challenge as /labs would lay them
// out, drafts included, each with why learners do not see it. The rules are the public catalog's (catalogView, liveChallenge in learner.ts):
// a challenge is live only when it is published and so is its track; a track is listed only when it holds a live challenge.
import type { ChallengeBody, Difficulty, LabKind } from "./types";
import { LEARNER_KINDS, type TrackRow } from "./learner";
import { publishCheckText } from "../adminUi/labs";
import type { PublishCheck } from "../adminApi/labs";

export type PreviewChallengeRow = { slug: string; status: string; doc: { trackSlug: string; kind: LabKind; draft: ChallengeBody; published: ChallengeBody | null; publishCheck?: PublishCheck | null } };
export type PreviewChallenge = { slug: string; title: string; difficulty: Difficulty; points: number; open: boolean; status: string; live: boolean; note: string | null; failing: string | null };
export type PreviewTrack = { slug: string; title: string; kind: LabKind; status: string; live: boolean; note: string | null; challenges: PreviewChallenge[] };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// The admin's mark for a published challenge whose solution failed tests at Publish (docs/architecture/labs-publish-with-failing-tests.md).
export const failingMark = (c: Pick<PreviewChallengeRow, "status" | "doc">): string | null => (c.status === "draft" ? null : publishCheckText(c.doc.publishCheck)?.mark ?? null);
const trackWord = (status: string) => (status === "archived" ? "archived" : "a draft");

// Whether learners see this challenge, and if not (or not as shown), why.
export function challengePreviewNote(trackStatus: string | null, c: Pick<PreviewChallengeRow, "status" | "doc">): { live: boolean; note: string | null } {
  if (c.status === "archived") return { live: false, note: "Archived: learners do not see it." };
  if (c.status !== "published" || !c.doc.published) return { live: false, note: "A draft: learners do not see it until it is published." };
  if (trackStatus !== "published") return { live: false, note: `Its track is ${trackWord(trackStatus ?? "draft")}: learners do not see it until the track is published.` };
  if (!same(c.doc.draft, c.doc.published)) return { live: true, note: "Learners see the published copy; this preview shows your newer draft." };
  return { live: true, note: null };
}

export function previewCatalog(tracks: TrackRow[], challenges: PreviewChallengeRow[]): PreviewTrack[] {
  const byOrder = <T extends { order: number; title: string }>(a: T, b: T) => a.order - b.order || a.title.localeCompare(b.title);
  return tracks
    .filter((t) => LEARNER_KINDS.includes(t.doc.kind))
    .map((t) => ({ t, order: t.doc.order ?? 0, title: t.doc.title }))
    .sort(byOrder)
    .map(({ t }) => {
      const list = challenges
        .filter((c) => c.doc.trackSlug === t.slug && c.doc.kind === t.doc.kind && c.doc.draft)
        .map((c) => ({ c, order: c.doc.draft.order, title: c.doc.draft.title }))
        .sort(byOrder)
        .map(({ c }) => {
          const v = challengePreviewNote(t.status, c);
          return { slug: c.slug, title: c.doc.draft.title, difficulty: c.doc.draft.difficulty, points: c.doc.draft.points, open: c.doc.draft.open, status: c.status, ...v, failing: failingMark(c) };
        });
      const live = t.status === "published" && list.some((c) => c.live);
      const note = t.status !== "published" ? `${t.status === "archived" ? "Archived" : "A draft track"}: learners see none of it.`
        : !live ? "No published challenge yet, so /labs does not show this track." : null;
      return { slug: t.slug, title: t.doc.title, kind: t.doc.kind, status: t.status, live, note, challenges: list };
    });
}
