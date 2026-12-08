// lib/adminApi/labs.ts
// Admin side of Open Labs (docs/architecture/open-labs.md): the stored document of a challenge and the pure operations on it. A challenge keeps a
// draft and a published copy (like the curriculum), so editing a live challenge never changes what learners see until Publish.
import { unprocessable } from "./envelope";
import type { ChallengeBody, LabKind } from "../labs/types";

export type ChallengeDoc = {
  title: string; trackSlug: string; kind: LabKind;     // title is a copy of the draft title, for search and lists
  draft: ChallengeBody; published: ChallengeBody | null; publishedAt: string | null;
  publishCheck?: PublishCheck | null;                  // the solution against the tests at the last Publish (admin only, never sent to learners)
};

// Publish always publishes (docs/architecture/labs-publish-with-failing-tests.md); the result of running the solution is kept for the portal.
export type PublishCheck = { at: string; passed: number; total: number; failing: string[]; error?: string };
export const MAX_FAILING_NAMES = 10;
export function publishCheckOf(at: Date, v: { passed: number; total: number; results: { name: string; pass: boolean }[] } | { error: string; total: number }): PublishCheck {
  if ("error" in v) return { at: at.toISOString(), passed: 0, total: v.total, failing: [], error: v.error };
  return { at: at.toISOString(), passed: v.passed, total: v.total, failing: v.results.filter((r) => !r.pass).map((r) => r.name).slice(0, MAX_FAILING_NAMES) };
}

// JSON with sorted keys, so two bodies with the same content compare equal whatever order their keys were written in.
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object).sort().filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const newChallengeDoc = (trackSlug: string, kind: LabKind, body: ChallengeBody): ChallengeDoc =>
  ({ title: body.title, trackSlug, kind, draft: body, published: null, publishedAt: null });

// An update changes the draft only. The track and the kind never change after creation.
export function editDraft(doc: ChallengeDoc, change: Partial<ChallengeBody>): ChallengeDoc {
  const clean = Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) as Partial<ChallengeBody>;
  const draft = { ...doc.draft, ...clean } as ChallengeBody;
  return { ...doc, title: draft.title, draft };
}

export const hasUnpublishedChanges = (doc: ChallengeDoc): boolean => !doc.published || stable(doc.published) !== stable(doc.draft);

export function publishDoc(doc: ChallengeDoc, now: Date, check: PublishCheck | null = null): ChallengeDoc {
  return { ...doc, published: doc.draft, publishedAt: now.toISOString(), publishCheck: check };
}

export function discardDoc(doc: ChallengeDoc): ChallengeDoc {
  if (!doc.published) throw unprocessable("There is no published version to go back to. Delete the draft instead");
  if (!hasUnpublishedChanges(doc)) throw unprocessable("There are no unpublished changes to discard");
  return { ...doc, title: doc.published.title, draft: doc.published };
}

// One open challenge per track (section 3a): another PUBLISHED open challenge in the same track blocks a second one.
export function openConflict(others: { slug: string; published: ChallengeBody | null }[], slug: string, body: ChallengeBody): string | null {
  if (!body.open) return null;
  const other = others.find((o) => o.slug !== slug && o.published?.open);
  return other ? `The track already has an open challenge ("${other.slug}"). Only one challenge per track can be open to everyone` : null;
}

export const challengeView = (doc: ChallengeDoc) => ({
  trackSlug: doc.trackSlug, kind: doc.kind, draft: doc.draft, published: doc.published, publishedAt: doc.publishedAt,
  hasUnpublishedChanges: hasUnpublishedChanges(doc), title: doc.title, publishCheck: doc.publishCheck ?? null,
});
