// lib/labs/learner.ts
// Pure rules for the learner side of Open Labs (slice L3, docs/architecture/open-labs.md sections 3, 3a and 15):
// what the Labs list shows, who may open a challenge, what a Submit body may hold, the rate limits, best scores, the next question,
// how a statement is split into text and code, and the guest's kept submission. No database, no network: tested in tests/unit/labs-learner.spec.ts.
import type { ChallengeBody, Difficulty, LabKind } from "./types";

// ---- the Labs list ----
export type TrackRow = { slug: string; status: string; doc: { title: string; kind: LabKind; description?: string; order?: number; courseSlug?: string } };
export type ChallengeRow = { slug: string; status: string; version: number; doc: { trackSlug: string; kind: LabKind; published: ChallengeBody | null } };
export type Progress = Record<string, { best: number; solved: boolean; attempts: number }>;

export type CatalogChallenge = { slug: string; title: string; difficulty: Difficulty; points: number; tags: string[]; open: boolean; best?: number; solved?: boolean; attempts?: number };
export type CatalogTrack = { slug: string; title: string; kind: LabKind; description: string; courseSlug?: string; challenges: CatalogChallenge[] };

// Kinds with a learner workspace: python (L3), git (L4) and linux (L5).
export const LEARNER_KINDS: readonly LabKind[] = ["python", "git", "linux"];

const byOrder = <T extends { order: number; title: string }>(a: T, b: T) => a.order - b.order || a.title.localeCompare(b.title);

// A challenge is on the list when it is published (status and a published copy) and its track is published and of a kind learners can use.
// Tracks with no such challenge are left out. Progress (signed-in learners only) is merged in per challenge.
export function catalogView(tracks: TrackRow[], challenges: ChallengeRow[], progress?: Progress): CatalogTrack[] {
  const live = tracks.filter((t) => t.status === "published" && LEARNER_KINDS.includes(t.doc.kind));
  return live
    .map((t) => ({ t, order: t.doc.order ?? 0, title: t.doc.title }))
    .sort(byOrder)
    .map(({ t }) => {
      const list = challenges
        .filter((c) => c.status === "published" && c.doc.published && c.doc.trackSlug === t.slug && c.doc.kind === t.doc.kind)
        .map((c) => ({ c, body: c.doc.published as ChallengeBody, order: (c.doc.published as ChallengeBody).order, title: (c.doc.published as ChallengeBody).title }))
        .sort(byOrder)
        .map(({ c, body }) => {
          const p = progress?.[c.slug];
          return { slug: c.slug, title: body.title, difficulty: body.difficulty, points: body.points, tags: body.tags, open: body.open, ...(p ? { best: p.best, solved: p.solved, attempts: p.attempts } : {}) };
        });
      return { slug: t.slug, title: t.doc.title, kind: t.doc.kind, description: t.doc.description ?? "", ...(t.doc.courseSlug ? { courseSlug: t.doc.courseSlug } : {}), challenges: list };
    })
    .filter((t) => t.challenges.length > 0);
}

// A table that is not there yet (SQL step 11b not run): Postgres says 42P01, PostgREST (Supabase) says PGRST205 from its schema cache.
export const isMissingTable = (e: { code?: string } | null | undefined) => e?.code === "PGRST205" || e?.code === "42P01";

// "Practice this lesson" (L7): a module's practice map { lessonId: challenge slug } becomes { lessonId: { title, href } } for challenges that are live in
// the public catalog; links to drafts, archived or deleted challenges are dropped, so a learner never sees a draft's title or slug.
export type PracticeLink = { title: string; href: string };
export function resolvePractice<M extends { practice?: unknown }>(modules: M[], tracks: CatalogTrack[]): Array<Omit<M, "practice"> & { practice?: Record<string, PracticeLink> }> {
  const live = new Map<string, PracticeLink>();
  for (const t of tracks) for (const c of t.challenges) live.set(c.slug, { title: c.title, href: `/labs/${t.slug}/${c.slug}` });
  return modules.map((m) => {
    const { practice, ...rest } = m;
    const out: Record<string, PracticeLink> = {};
    if (practice && typeof practice === "object" && !Array.isArray(practice)) {
      for (const [lesson, slug] of Object.entries(practice as Record<string, unknown>)) { const l = typeof slug === "string" ? live.get(slug) : undefined; if (l) out[lesson] = l; }
    }
    return Object.keys(out).length ? { ...rest, practice: out } : rest;
  });
}

// The live practice track for a course page ("Practice this course"): the first catalog track tied to that course, or null.
export function practiceTrack(tracks: CatalogTrack[], courseSlug: string): { slug: string; title: string; href: string; challenges: number } | null {
  const t = tracks.find((x) => x.courseSlug === courseSlug && x.challenges.length > 0);
  return t ? { slug: t.slug, title: t.title, href: `/labs#${t.slug}`, challenges: t.challenges.length } : null;
}

// The published, learner-usable challenge, or null (unknown, draft, archived, wrong kind, or its track is not live).
export function liveChallenge(track: TrackRow | null, row: ChallengeRow | null): { body: ChallengeBody; version: number; trackSlug: string; kind: LabKind } | null {
  if (!row || row.status !== "published" || !row.doc.published) return null;
  if (!track || track.status !== "published" || track.slug !== row.doc.trackSlug || track.doc.kind !== row.doc.kind) return null;
  if (!LEARNER_KINDS.includes(row.doc.kind)) return null;
  return { body: row.doc.published, version: row.version, trackSlug: row.doc.trackSlug, kind: row.doc.kind };
}

// Section 3a: the open challenge is for anyone; every other one needs sign-in.
export const canOpen = (open: boolean, signedIn: boolean) => open || signedIn;

// The question after `slug` in its track's list order, or null at the end.
export function nextChallengeSlug(track: CatalogTrack, slug: string): string | null {
  const i = track.challenges.findIndex((c) => c.slug === slug);
  return i >= 0 && i + 1 < track.challenges.length ? track.challenges[i + 1].slug : null;
}

// ---- Submit ----
// Python sends its code; git (and later linux) sends the command log typed in the terminal. The route picks what the challenge's kind needs.
export const SUBMIT_LIMITS = { codeChars: 20_000, hints: 20, durationMs: 24 * 3600_000, commands: 200, commandChars: 300 } as const;
export type SubmitBody = { code?: string; commands?: string[]; claim: boolean; hintsUsed: number; durationMs: number };

export function parseSubmit(body: unknown): { ok: true; value: SubmitBody } | { ok: false; message: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, message: "Send a JSON object" };
  const b = body as Record<string, unknown>;
  const out: SubmitBody = { claim: false, hintsUsed: 0, durationMs: 0 };
  if (b.code !== undefined && b.commands !== undefined) return { ok: false, message: "Send code or commands, not both" };
  if (b.commands !== undefined) {
    if (!Array.isArray(b.commands) || !b.commands.length) return { ok: false, message: "commands must be a list with at least one command" };
    if (b.commands.length > SUBMIT_LIMITS.commands) return { ok: false, message: `commands may hold at most ${SUBMIT_LIMITS.commands} commands` };
    if (!b.commands.every((c) => typeof c === "string" && c.length <= SUBMIT_LIMITS.commandChars && !/[\u0000\n\r]/.test(c))) return { ok: false, message: `each command must be one line of at most ${SUBMIT_LIMITS.commandChars} characters` };
    out.commands = b.commands as string[];
  } else {
    if (typeof b.code !== "string" || !b.code.trim()) return { ok: false, message: "code is required" };
    if (b.code.length > SUBMIT_LIMITS.codeChars) return { ok: false, message: `code must be at most ${SUBMIT_LIMITS.codeChars} characters` };
    if (b.code.includes("\u0000")) return { ok: false, message: "code must not contain a NUL character" };
    out.code = b.code;
  }
  if (b.claim !== undefined && typeof b.claim !== "boolean") return { ok: false, message: "claim must be true or false" };
  const whole = (v: unknown, max: number) => v === undefined ? 0 : Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, max) : null;
  const hintsUsed = whole(b.hintsUsed, SUBMIT_LIMITS.hints);
  const durationMs = whole(b.durationMs, SUBMIT_LIMITS.durationMs);
  if (hintsUsed === null) return { ok: false, message: "hintsUsed must be a whole number" };
  if (durationMs === null) return { ok: false, message: "durationMs must be a whole number" };
  return { ok: true, value: { ...out, claim: b.claim === true, hintsUsed, durationMs } };
}

// What is saved as the submitted text of an attempt: the code, or the command log one command per line.
export const submittedText = (b: SubmitBody) => b.code ?? (b.commands ?? []).join("\n");

// Server grading costs compute: guests (by address) get less than signed-in learners (by user). Two windows each: a burst and an hour.
export function submitLimits(who: { userId: string } | { ip: string }): { key: string; windowSeconds: number; limit: number }[] {
  const [id, burst, hour] = "userId" in who ? [`user:${who.userId}`, 6, 60] : [`ip:${who.ip}`, 3, 20];
  return [
    { key: `lab-submit:${id}`, windowSeconds: 60, limit: burst },
    { key: `lab-submit-h:${id}`, windowSeconds: 3600, limit: hour },
  ];
}

// The row kept for a signed-in learner's Submit (table lab_attempts, docs/testing/sql/step11b-lab-attempts.sql).
export function attemptRow(a: { userId: string; challengeSlug: string; trackSlug: string; version: number; code: string; passed: number; total: number; score: number; hintsUsed: number; durationMs: number }) {
  return {
    user_id: a.userId, challenge_slug: a.challengeSlug, track_slug: a.trackSlug, challenge_version: a.version, submitted: a.code.slice(0, 65536),
    passed: a.passed, total: Math.max(1, a.total), score: a.score, hints_used: Math.min(a.hintsUsed, SUBMIT_LIMITS.hints), duration_ms: a.durationMs,
  };
}

// Best score, solved flag and number of attempts per challenge, from a learner's saved rows.
export function progressFrom(rows: { challenge_slug: string; score: number; passed: number; total: number }[]): Progress {
  const out: Progress = {};
  for (const r of rows) {
    const p = out[r.challenge_slug] ?? { best: 0, solved: false, attempts: 0 };
    out[r.challenge_slug] = { best: Math.max(p.best, r.score), solved: p.solved || (r.total > 0 && r.passed === r.total), attempts: p.attempts + 1 };
  }
  return out;
}

// The n-th hint (1-based) or null.
export function hintAt(body: ChallengeBody, n: number): string | null {
  return Number.isInteger(n) && n >= 1 && n <= body.hints.length ? body.hints[n - 1] : null;
}

// ---- statement text ----
// A statement is plain text with ``` fenced code blocks. It is never rendered as HTML: the page shows text and code segments as text nodes.
export type Segment = { type: "text"; text: string } | { type: "code"; lang: string; text: string };
export function splitStatement(md: string): Segment[] {
  const out: Segment[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let buf: string[] = [];
  let code: { lang: string; lines: string[] } | null = null;
  const flushText = () => { const t = buf.join("\n").replace(/^\n+|\n+$/g, ""); if (t) out.push({ type: "text", text: t }); buf = []; };
  for (const line of lines) {
    const fence = /^\s*```\s*([\w+-]*)\s*$/.exec(line);
    if (code) {
      if (fence && !fence[1]) { out.push({ type: "code", lang: code.lang, text: code.lines.join("\n") }); code = null; }
      else code.lines.push(line);
    } else if (fence) { flushText(); code = { lang: fence[1] || "", lines: [] }; }
    else buf.push(line);
  }
  if (code) out.push({ type: "code", lang: code.lang, text: code.lines.join("\n") });   // an unclosed block runs to the end
  flushText();
  return out;
}

// ---- the guest's kept submission (sessionStorage, section 3a) ----
export type GuestResult = { passed: number; total: number; score: number };
export type GuestKept = { slug: string; trackSlug: string; code?: string; commands?: string[]; result: GuestResult; at: number };
type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
export const GUEST_KEY = "labs:guest-submission";
const GUEST_TTL_MS = 24 * 3600_000;

export function keepGuest(store: KV, kept: GuestKept): void {
  try { store.setItem(GUEST_KEY, JSON.stringify(kept)); } catch { /* storage full or blocked: the guest just loses the copy */ }
}
export function readGuest(store: KV, now: number): GuestKept | null {
  try {
    const raw = store.getItem(GUEST_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as GuestKept;
    const answer = typeof v?.code === "string" ? v.code.length <= SUBMIT_LIMITS.codeChars && v.commands === undefined
      : Array.isArray(v?.commands) && v.commands.length > 0 && v.commands.length <= SUBMIT_LIMITS.commands && v.commands.every((c) => typeof c === "string");
    const fine = v && typeof v.slug === "string" && typeof v.trackSlug === "string" && answer &&
      typeof v.at === "number" && now - v.at < GUEST_TTL_MS && v.result && Number.isInteger(v.result.passed) && Number.isInteger(v.result.total);
    if (!fine) { store.removeItem(GUEST_KEY); return null; }
    return v;
  } catch { try { store.removeItem(GUEST_KEY); } catch { /* ignore */ } return null; }
}
export function clearGuest(store: KV): void { try { store.removeItem(GUEST_KEY); } catch { /* ignore */ } }
