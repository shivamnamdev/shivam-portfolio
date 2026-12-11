import { test, expect } from '@playwright/test';
import { LAB_TABS, filterTracks, levelTables, initialTab, labTabs, rowStatus, tabStats, trackSolved, firstOpenKey, trackTables } from '../../lib/labs/catalogTabs';
import type { CatalogChallenge, CatalogTrack } from '../../lib/labs/learner';

// The /labs technology tabs (docs/architecture/labs-catalog-tabs.md section 3).
const ch = (slug: string, over: Partial<CatalogChallenge> = {}): CatalogChallenge => ({ slug, title: slug, difficulty: 'easy', points: 10, tags: [], ...over });
const tr = (slug: string, kind: CatalogTrack['kind'], challenges: CatalogChallenge[]): CatalogTrack => ({ slug, title: slug, kind, description: '', challenges });

const PY = tr('py-basics', 'python', [ch('p1', { title: 'Add Two', tags: ['Math'] }), ch('p2', { difficulty: 'medium', title: 'Reverse a word' }), ch('p3', { difficulty: 'hard', title: 'Sort' })]);
const PY2 = tr('py-more', 'python', [ch('q1', { title: 'Loops' })]);
const LX = tr('linux-1', 'linux', [ch('l1', { title: 'List files' })]);

test.describe('Labs catalog tabs @unit', () => {
  test('[LABTAB-UNIT-001] tabs come in a fixed order; a tab is enabled only when it holds a live challenge', () => {
    const tabs = labTabs([PY, PY2, LX]);
    expect(tabs.map((t) => t.id)).toEqual(['python', 'git', 'linux', 'docker', 'kubernetes', 'sql']);
    expect(tabs.map((t) => t.enabled)).toEqual([true, false, true, false, false, false]);
    expect(tabs[0]).toMatchObject({ trackCount: 2, challengeCount: 4 });
    expect(tabs[1]).toMatchObject({ trackCount: 0, challengeCount: 0 });
    // a track with no challenge does not light up its tab
    expect(labTabs([tr('git-empty', 'git', [])])[1].enabled).toBe(false);
  });

  test('[LABTAB-UNIT-002] Docker, Kubernetes and SQL have no lab kind, so they are always greyed', () => {
    for (const id of ['docker', 'kubernetes', 'sql']) expect(LAB_TABS.find((t) => t.id === id)!.kinds).toEqual([]);
    const every = labTabs([PY, LX, tr('g', 'git', [ch('g1')])]);
    expect(every.filter((t) => !t.enabled).map((t) => t.id)).toEqual(['docker', 'kubernetes', 'sql']);
  });

  test('[LABTAB-UNIT-003] the first tab: ?tab=, then the #track of the address, then the first enabled, else none', () => {
    const tracks = [PY, LX];
    const tabs = labTabs(tracks);
    expect(initialTab(tabs, 'linux', null, tracks)).toBe('linux');
    expect(initialTab(tabs, 'linux', 'py-basics', tracks)).toBe('linux');          // the query wins over the hash
    expect(initialTab(tabs, 'git', null, tracks)).toBe('python');                    // a greyed tab is never opened
    expect(initialTab(tabs, 'nonsense', null, tracks)).toBe('python');
    expect(initialTab(tabs, null, 'linux-1', tracks)).toBe('linux');                // "Practice this course" link
    expect(initialTab(tabs, null, 'no-such-track', tracks)).toBe('python');
    expect(initialTab(tabs, null, null, tracks)).toBe('python');
    expect(initialTab(labTabs([]), 'python', null, [])).toBeNull();
  });

  test('[LABTAB-UNIT-004] header numbers for a guest: questions and the points they are worth, no solved count and no locks', () => {
    const s = tabStats([PY, PY2, LX], LAB_TABS[0], false);
    expect(s).toEqual({ total: 4, maxPoints: 40, byDifficulty: { easy: { total: 2 }, medium: { total: 1 }, hard: { total: 1 } } });
    expect('solved' in s).toBe(false);
    expect('points' in s).toBe(false);
    expect(tabStats([], LAB_TABS[3], false)).toEqual({ total: 0, maxPoints: 0, byDifficulty: { easy: { total: 0 }, medium: { total: 0 }, hard: { total: 0 } } });
  });

  test('[LABTAB-UNIT-005] header numbers for a signed-in learner count solved per difficulty; tried is not solved', () => {
    const mine = tr('py-basics', 'python', [ch('p1', { solved: true, best: 10 }), ch('p2', { difficulty: 'medium', best: 5 }), ch('p3', { difficulty: 'hard', solved: true, best: 10 })]);
    const s = tabStats([mine, LX], LAB_TABS[0], true);
    expect(s).toEqual({ total: 3, maxPoints: 30, solved: 2, points: 25, byDifficulty: { easy: { total: 1, solved: 1 }, medium: { total: 1, solved: 0 }, hard: { total: 1, solved: 1 } } });
    expect(trackSolved(mine)).toEqual({ solved: 2, total: 3 });
    expect(mine.challenges.map(rowStatus)).toEqual(['solved', 'tried', 'solved']);
    expect(rowStatus({})).toBe('new');
    expect(rowStatus({ best: 0 })).toBe('tried');
  });

  test('[LABTAB-UNIT-006] search matches title or tag, ignores case and spaces, keeps the tab only, and drops empty tracks', () => {
    const tab = LAB_TABS[0];
    expect(filterTracks([PY, PY2, LX], tab, '').map((t) => t.slug)).toEqual(['py-basics', 'py-more']);
    expect(filterTracks([PY, PY2, LX], tab, '   ').map((t) => t.challenges.length)).toEqual([3, 1]);
    const byTitle = filterTracks([PY, PY2, LX], tab, '  REVERSE ');
    expect(byTitle.map((t) => [t.slug, t.challenges.map((c) => c.slug)])).toEqual([['py-basics', ['p2']]]);
    expect(filterTracks([PY, PY2], tab, 'math')[0].challenges.map((c) => c.slug)).toEqual(['p1']);   // a tag
    expect(filterTracks([PY, PY2, LX], tab, 'list files')).toEqual([]);                              // other tab's challenge
    expect(filterTracks([PY], tab, 'zzz')).toEqual([]);
    expect(PY.challenges).toHaveLength(3);                                                            // the input is not changed
  });

  test('[LABTAB-UNIT-007] a track splits into Easy, Medium and Hard tables, in that order; empty levels give no table; the track order is kept inside', () => {
    const t = tr('mixed', 'python', [ch('h1', { difficulty: 'hard' }), ch('e1'), ch('m1', { difficulty: 'medium' }), ch('e2'), ch('h2', { difficulty: 'hard' })]);
    expect(levelTables(t).map((l) => [l.level, l.label, l.challenges.map((c) => c.slug)])).toEqual([
      ['easy', 'Easy', ['e1', 'e2']], ['medium', 'Medium', ['m1']], ['hard', 'Hard', ['h1', 'h2']],
    ]);
    expect(levelTables(tr('easy-only', 'python', [ch('a'), ch('b')])).map((l) => l.level)).toEqual(['easy']);
    expect(levelTables(tr('no-medium', 'python', [ch('h', { difficulty: 'hard' }), ch('e')])).map((l) => l.level)).toEqual(['easy', 'hard']);
    expect(levelTables(tr('empty', 'python', []))).toEqual([]);
  });

  test('[LABTAB-UNIT-008] the search runs before the split, so a level the search empties gets no table', () => {
    const [basics] = filterTracks([PY], LAB_TABS[0], 'reverse');
    expect(levelTables(basics).map((l) => [l.level, l.challenges.map((c) => c.slug)])).toEqual([['medium', ['p2']]]);
    expect(levelTables(PY).map((l) => l.level)).toEqual(['easy', 'medium', 'hard']);
  });

  test('[LABDAY-UNIT-001] titles with a day give one table per day, in day order, with undated questions last; other tracks keep the levels', () => {
    const t = tr('days', 'python', [ch('b', { title: 'Day 10.01: B' }), ch('x', { title: 'Warm up' }), ch('a', { title: 'Day 02.02: A', difficulty: 'hard' }), ch('c', { title: 'day 2: C' })]);
    expect(trackTables(t).map((x) => [x.key, x.label, x.level, x.challenges.map((c) => c.slug)])).toEqual([
      ['day-2', 'Day 02', undefined, ['a', 'c']], ['day-10', 'Day 10', undefined, ['b']], ['day-other', 'More questions', undefined, ['x']],
    ]);
    const plain = tr('plain', 'python', [ch('p', { title: 'Days of the week' }), ch('q', { title: 'A sunny day 3', difficulty: 'hard' })]);
    expect(trackTables(plain).map((x) => x.key)).toEqual(['level-easy', 'level-hard']);
    expect(trackTables(tr('empty', 'python', []))).toEqual([]);
  });

  test('[LABDAY-UNIT-002] a mapped track shows the topic instead of the day; an unmapped day or track keeps "Day NN"', () => {
    const q = (title: string) => ({ slug: title, title, difficulty: 'easy' as const, points: 2, tags: [] });
    const challenges = [q('Day 12.01: A triangle'), q('Day 06.01: Count'), q('Day 11.01: First character'), q('Day 08.01: Not in the map')];
    expect(trackTables({ slug: 'python-beginners-python-practice', challenges }).map((t) => t.label)).toEqual(['While Loop', 'Day 08', 'String', 'Loop Patterns']);
    expect(trackTables({ slug: 'another-course', challenges }).map((t) => t.label)).toEqual(['Day 06', 'Day 08', 'Day 11', 'Day 12']);
  });

  test('[LABDAY-UNIT-003] the day that starts open is the first with an unsolved question; none when all are solved', () => {
    const q = (title: string, solved?: boolean) => ({ slug: title, title, difficulty: 'easy' as const, points: 2, tags: [], solved });
    const open = (...c: ReturnType<typeof q>[]) => firstOpenKey(trackTables({ challenges: c }));
    expect(open(q('Day 01.01: a'), q('Day 02.01: b'))).toBe('day-1');
    expect(open(q('Day 01.01: a', true), q('Day 02.01: b', true), q('Day 02.02: c', false))).toBe('day-2');
    expect(open(q('Day 01.01: a', true))).toBeNull();
    expect(firstOpenKey([])).toBeNull();
  });
});
