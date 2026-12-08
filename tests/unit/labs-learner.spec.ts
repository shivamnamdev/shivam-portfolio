import { test, expect } from '@playwright/test';
import {
  GUEST_KEY, SUBMIT_LIMITS, attemptRow, catalogView, clearGuest, hintAt, keepGuest, liveChallenge, nextChallengeSlug, parseSubmit,
  progressFrom, readGuest, splitStatement, submitLimits, type ChallengeRow, type TrackRow,
} from '../../lib/labs/learner';
import { fromBase64, toBase64 } from '../../lib/labs/b64';
import { MARKER, buildPythonGrader, parsePythonReport } from '../../lib/labs/pythonGrader';
import { learnerChallenge } from '../../lib/labs/learnerView';
import type { ChallengeBody } from '../../lib/labs/types';

// Open Labs slice L3: learner rules (docs/architecture/open-labs.md sections 3, 3a and 15).
const body = (over: Partial<ChallengeBody> = {}): ChallengeBody => ({
  title: 'Hello', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Print hello',
  starter: { code: '' }, checks: [{ id: 't1', name: 'Sample', visibility: 'sample', kind: 'stdout', expected: 'hello', compare: 'trim' }],
  hints: ['one', 'two'], solution: { code: 'print("hello")' }, ...over,
});
const track = (slug: string, over: { status?: string; doc?: Partial<TrackRow['doc']> } = {}): TrackRow =>
  ({ slug, status: 'published', ...over, doc: { title: slug.toUpperCase(), kind: 'python', order: 0, ...(over.doc ?? {}) } });
const challenge = (slug: string, trackSlug: string, pub: Partial<ChallengeBody> | null = {}, status = 'published'): ChallengeRow =>
  ({ slug, status, version: 3, doc: { trackSlug, kind: 'python', published: pub === null ? null : body(pub) } });

test.describe('Open Labs learner rules (L3) @unit', () => {
  test('[LABL-UNIT-001] the list shows published python tracks with published challenges, in order', () => {
    const tracks = [track('b', { doc: { order: 2 } }), track('a', { doc: { order: 1 } }), track('draft', { status: 'draft' }), track('git', { doc: { kind: 'git' } }), track('empty')];
    const challenges = [
      challenge('a2', 'a', { title: 'Second', order: 2 }), challenge('a1', 'a', { title: 'First', order: 1, open: true }),
      challenge('a-draft', 'a', {}, 'draft'), challenge('a-null', 'a', null), challenge('a-arch', 'a', {}, 'archived'),
      challenge('b1', 'b'), challenge('d1', 'draft'), challenge('g1', 'git'),
    ];
    const v = catalogView(tracks, challenges);
    expect(v.map((t) => t.slug)).toEqual(['a', 'b']);
    expect(v[0].challenges.map((c) => c.slug)).toEqual(['a1', 'a2']);
    expect(v[0].challenges[0]).toEqual({ slug: 'a1', title: 'First', difficulty: 'easy', points: 10, tags: [] });   // a stored open flag is not passed on
    expect(JSON.stringify(v)).not.toContain('print("hello")');   // no solution, hints or tests on the list
    expect(JSON.stringify(v)).not.toContain('"one"');
  });

  test('[LABL-UNIT-002] the list carries the learner progress when there is some', () => {
    const v = catalogView([track('a')], [challenge('a1', 'a'), challenge('a2', 'a')], { a1: { best: 7, solved: false, attempts: 2 } });
    expect(v[0].challenges[0]).toMatchObject({ best: 7, solved: false, attempts: 2 });
    expect(v[0].challenges[1].best).toBeUndefined();
  });

  test('[LABL-UNIT-003] a challenge is live only when it and its track are published and of a learner kind', () => {
    expect(liveChallenge(track('a'), challenge('a1', 'a'))).toMatchObject({ version: 3, trackSlug: 'a', kind: 'python' });
    expect(liveChallenge(null, challenge('a1', 'a'))).toBeNull();
    expect(liveChallenge(track('a', { status: 'archived' }), challenge('a1', 'a'))).toBeNull();
    expect(liveChallenge(track('a'), challenge('a1', 'a', {}, 'draft'))).toBeNull();
    expect(liveChallenge(track('a'), challenge('a1', 'a', null))).toBeNull();
    expect(liveChallenge(track('other'), challenge('a1', 'a'))).toBeNull();
    expect(liveChallenge(track('a', { doc: { kind: 'git' } }), challenge('a1', 'a'))).toBeNull();
    expect(liveChallenge(track('a'), null)).toBeNull();
  });

  test('[LABL-UNIT-004] every published challenge is open: no open flag reaches the list or the challenge, whatever was stored', () => {
    const [t] = catalogView([track('a')], [challenge('o', 'a', { open: true }), challenge('c', 'a', { open: false })]);
    for (const c of t.challenges) expect('open' in c).toBe(false);
    expect('open' in learnerChallenge('o', 'a', 'python', body({ open: true }))).toBe(false);
  });

  test('[LABL-UNIT-005] the next question follows the list order and ends with null', () => {
    const [t] = catalogView([track('a')], [challenge('x', 'a', { order: 1 }), challenge('y', 'a', { order: 2 })]);
    expect(nextChallengeSlug(t, 'x')).toBe('y');
    expect(nextChallengeSlug(t, 'y')).toBeNull();
    expect(nextChallengeSlug(t, 'nope')).toBeNull();
  });

  test('[LABL-UNIT-006] a Submit body: code required and capped, counters whole numbers, extras clamped', () => {
    expect(parseSubmit({ code: 'print(1)' })).toEqual({ ok: true, value: { code: 'print(1)', claim: false, hintsUsed: 0, durationMs: 0 } });
    expect(parseSubmit({ code: 'x', claim: true, hintsUsed: 99, durationMs: 1e12 })).toEqual({ ok: true, value: { code: 'x', claim: true, hintsUsed: SUBMIT_LIMITS.hints, durationMs: SUBMIT_LIMITS.durationMs } });
    expect(parseSubmit({ code: 'x'.repeat(SUBMIT_LIMITS.codeChars) }).ok).toBe(true);
    for (const bad of [null, [], 'code', {}, { code: '' }, { code: '   ' }, { code: 5 }, { code: 'x'.repeat(SUBMIT_LIMITS.codeChars + 1) }, { code: 'a\u0000b' },
      { code: 'x', claim: 'yes' }, { code: 'x', hintsUsed: -1 }, { code: 'x', hintsUsed: 1.5 }, { code: 'x', durationMs: '5' }]) {
      expect(parseSubmit(bad).ok, JSON.stringify(bad)?.slice(0, 40)).toBe(false);
    }
  });

  test('[LABL-UNIT-007] guests get tighter grading limits than signed-in learners, keyed apart', () => {
    const user = submitLimits({ userId: 'u1' });
    const guest = submitLimits({ ip: '1.2.3.4' });
    expect(user.map((l) => l.key)).toEqual(['lab-submit:user:u1', 'lab-submit-h:user:u1']);
    expect(guest.map((l) => l.key)).toEqual(['lab-submit:ip:1.2.3.4', 'lab-submit-h:ip:1.2.3.4']);
    for (let i = 0; i < 2; i++) { expect(guest[i].windowSeconds).toBe(user[i].windowSeconds); expect(guest[i].limit).toBeLessThan(user[i].limit); }
  });

  test('[LABL-UNIT-008] the saved row and the progress derived from rows', () => {
    const row = attemptRow({ userId: 'u', challengeSlug: 'c', trackSlug: 't', version: 4, code: 'x'.repeat(70_000), passed: 2, total: 0, score: 5, hintsUsed: 50, durationMs: 9 });
    expect(row).toMatchObject({ user_id: 'u', challenge_slug: 'c', track_slug: 't', challenge_version: 4, passed: 2, total: 1, score: 5, hints_used: SUBMIT_LIMITS.hints, duration_ms: 9 });
    expect(row.submitted.length).toBe(65536);
    expect(progressFrom([
      { challenge_slug: 'a', score: 3, passed: 1, total: 3 }, { challenge_slug: 'a', score: 10, passed: 3, total: 3 }, { challenge_slug: 'a', score: 6, passed: 2, total: 3 },
      { challenge_slug: 'b', score: 0, passed: 0, total: 2 },
    ])).toEqual({ a: { best: 10, solved: true, attempts: 3 }, b: { best: 0, solved: false, attempts: 1 } });
    expect(progressFrom([])).toEqual({});
  });

  test('[LABL-UNIT-009] hints are served one at a time by number', () => {
    expect(hintAt(body(), 1)).toBe('one');
    expect(hintAt(body(), 2)).toBe('two');
    for (const n of [0, 3, -1, 1.5, NaN]) expect(hintAt(body(), n), String(n)).toBeNull();
  });

  test('[LABL-UNIT-010] a statement splits into text and code blocks, never HTML', () => {
    expect(splitStatement('Read a name.\n\n```python\nname = input()\nprint(name)\n```\nThen <b>print</b> it.')).toEqual([
      { type: 'text', text: 'Read a name.' },
      { type: 'code', lang: 'python', text: 'name = input()\nprint(name)' },
      { type: 'text', text: 'Then <b>print</b> it.' },   // kept as text: the page renders it as a text node
    ]);
    expect(splitStatement('```\nopen')).toEqual([{ type: 'code', lang: '', text: 'open' }]);
    expect(splitStatement('a\r\nb')).toEqual([{ type: 'text', text: 'a\nb' }]);
    expect(splitStatement('')).toEqual([]);
    expect(splitStatement('```js\n```\n')).toEqual([{ type: 'code', lang: 'js', text: '' }]);
  });

  test('[LABL-UNIT-011] the guest kept submission: kept, read back, refused when stale or broken, cleared', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    const kept = { slug: 'a1', trackSlug: 'a', code: 'print(1)', result: { passed: 1, total: 2, score: 5 }, at: 1000 };
    keepGuest(store, kept);
    expect(readGuest(store, 2000)).toEqual(kept);
    expect(readGuest(store, 1000 + 24 * 3600_000)).toBeNull();
    expect(m.has(GUEST_KEY)).toBe(false);        // a stale one is removed
    m.set(GUEST_KEY, '{broken');
    expect(readGuest(store, 2000)).toBeNull();
    m.set(GUEST_KEY, JSON.stringify({ ...kept, code: 5 }));
    expect(readGuest(store, 2000)).toBeNull();
    keepGuest(store, kept);
    clearGuest(store);
    expect(readGuest(store, 2000)).toBeNull();
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(() => keepGuest(full, kept)).not.toThrow();
    expect(() => clearGuest(full)).not.toThrow();
  });

  test('[LABL-UNIT-012] base64 works the same in the browser and the server, UTF-8 included; the grader round trip still holds', () => {
    for (const s of ['', 'hello', 'नमस्ते 👋', 'x'.repeat(100_000)]) {
      expect(fromBase64(toBase64(s))).toBe(s);
      expect(toBase64(s)).toBe(Buffer.from(s, 'utf8').toString('base64'));
    }
    expect(() => fromBase64('%%%')).toThrow();
    const script = buildPythonGrader([{ id: 't1', name: 'नाम', visibility: 'sample', kind: 'stdout', expected: 'é', compare: 'exact' }], 'nonce-abcdefgh');
    const payload = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(script)![1];
    expect(JSON.parse(fromBase64(payload))[0].name).toBe('नाम');
    const line = `${MARKER}nonce-abcdefgh:${toBase64(JSON.stringify([{ id: 't1', pass: true, actual: 'é' }]))}`;
    expect(parsePythonReport(`out\n${line}`, 'nonce-abcdefgh')).toEqual([{ id: 't1', pass: true, actual: 'é' }]);
  });
});
