import { test, expect } from '@playwright/test';
import { lessonCheck, lessonPatchShape, patchLesson, toLegacy, wholeShape, type Module } from '../../lib/adminApi/curriculum';
import { parseObject } from '../../lib/adminApi/validate';
import { resolvePractice, type CatalogTrack } from '../../lib/labs/learner';
import { practiceNote, practiceOptions, type ChallengeView } from '../../lib/adminUi/labs';

// Open Labs slice L7 (docs/architecture/open-labs.md section 19): "Practice this lesson", a curriculum lesson linked to a lab challenge.
const VIDEO = 'dQw4w9WgXcQ';
const MODS: Module[] = [{ id: 'm-abcdefgh', title: 'Basics', advanced: false, lessons: [
  { id: VIDEO, kind: 'video', title: 'Variables', practice: 'add-two' },
  { id: 'doc-notes', kind: 'document', title: 'Notes' },
] }];
const CATALOG: CatalogTrack[] = [{ slug: 'python-basics', title: 'Python basics', kind: 'python', description: '', challenges: [
  { slug: 'add-two', title: 'Add two numbers', difficulty: 'easy', points: 10, tags: [], open: true },
] }];

test.describe('Open Labs lesson links (L7) @unit', () => {
  test('[LABK-UNIT-001] a lesson may carry a practice challenge slug; a bad slug is refused', () => {
    expect(lessonCheck({ id: VIDEO, practice: 'add-two' })).toEqual({ ok: true, value: { id: VIDEO, kind: 'video', practice: 'add-two' } });
    expect(lessonCheck({ id: VIDEO })).toEqual({ ok: true, value: { id: VIDEO, kind: 'video' } });
    for (const bad of ['Add Two', '-x', '', 'a'.repeat(101), 3]) expect(lessonCheck({ id: VIDEO, practice: bad }).ok, String(bad)).toBe(false);
    expect(lessonCheck({ id: VIDEO, practice: null })).toEqual({ ok: true, value: { id: VIDEO, kind: 'video' } });   // null means not set, as for every optional field
    const whole = parseObject({ modules: [{ title: 'M', lessons: [{ id: VIDEO, practice: 'add-two' }] }] }, wholeShape) as { modules: { lessons: { practice?: string }[] }[] };
    expect(whole.modules[0].lessons[0].practice).toBe('add-two');
  });

  test('[LABK-UNIT-002] the lesson patch sets, changes and removes the link (null), and leaves it alone when absent', () => {
    expect(parseObject({ practice: 'sum-list' }, lessonPatchShape)).toMatchObject({ practice: 'sum-list' });
    expect(parseObject({ practice: null }, lessonPatchShape)).toMatchObject({ practice: null });
    expect(() => parseObject({ practice: 'Bad Slug' }, lessonPatchShape)).toThrow();
    expect(patchLesson(MODS, VIDEO, { practice: 'sum-list' })[0].lessons[0].practice).toBe('sum-list');
    expect('practice' in patchLesson(MODS, VIDEO, { practice: null })[0].lessons[0]).toBe(false);
    expect(patchLesson(MODS, VIDEO, { title: 'New' })[0].lessons[0]).toMatchObject({ title: 'New', practice: 'add-two' });
    expect(patchLesson(MODS, 'doc-notes', { practice: 'add-two' })[0].lessons[1].practice).toBe('add-two');
    expect(MODS[0].lessons[0].practice).toBe('add-two');                              // the input is not changed
  });

  test('[LABK-UNIT-003] the learner layout carries a practice map only for modules that have links', () => {
    expect(toLegacy(MODS)[0]).toMatchObject({ videoIds: [VIDEO, 'doc-notes'], practice: { [VIDEO]: 'add-two' } });
    const none = toLegacy([{ ...MODS[0], lessons: [{ id: VIDEO, kind: 'video' }] }])[0];
    expect('practice' in none).toBe(false);
  });

  test('[LABK-UNIT-004] resolvePractice links live challenges only; drafts, unknown slugs and junk are dropped without leaking', () => {
    const layout = [
      { moduleTitle: 'A', videoIds: [VIDEO, 'doc-a', 'doc-b'], practice: { [VIDEO]: 'add-two', 'doc-a': 'secret-draft', 'doc-b': 42 } },
      { moduleTitle: 'B', videoIds: ['doc-c'] },
      { moduleTitle: 'C', videoIds: ['doc-d'], practice: { 'doc-d': 'secret-draft' } },
      { moduleTitle: 'D', videoIds: [], practice: 'not a map' },
    ];
    const out = resolvePractice(layout, CATALOG);
    expect(out[0]).toEqual({ moduleTitle: 'A', videoIds: [VIDEO, 'doc-a', 'doc-b'], practice: { [VIDEO]: { title: 'Add two numbers', href: '/labs/python-basics/add-two' } } });
    expect(out[1]).toEqual({ moduleTitle: 'B', videoIds: ['doc-c'] });
    expect('practice' in out[2]).toBe(false);
    expect('practice' in out[3]).toBe(false);
    expect(JSON.stringify(out)).not.toContain('secret-draft');
    expect(resolvePractice(layout, []).every((m) => !('practice' in m))).toBe(true);   // Labs unavailable: no links, lessons unchanged
  });

  const ch = (slug: string, title: string, trackSlug: string, status: string, published: boolean) =>
    ({ slug, title, trackSlug, status, published: published ? {} : null }) as unknown as ChallengeView;
  const LIST = [ch('b-two', 'Two', 'git-basics', 'draft', false), ch('a-one', 'One', 'python-basics', 'published', true), ch('c-old', 'Old', 'git-basics', 'archived', true)];
  test('[LABK-UNIT-005] the editor picker lists challenges by track and title with their status, and keeps a saved link that is missing', () => {
    expect(practiceOptions(LIST, '')).toEqual([
      { value: 'c-old', label: 'Old (git-basics, archived)' },
      { value: 'b-two', label: 'Two (git-basics, draft)' },
      { value: 'a-one', label: 'One (python-basics, published)' },
    ]);
    expect(practiceOptions(LIST, 'gone')[0]).toEqual({ value: 'gone', label: 'gone (not found in Labs)' });
    expect(practiceOptions([], '')).toEqual([]);
  });

  test('[LABK-UNIT-006] the editor note says when learners will not see the link', () => {
    expect(practiceNote(LIST, '')).toBeNull();
    expect(practiceNote(LIST, 'a-one')).toBeNull();
    expect(practiceNote(LIST, 'b-two')).toContain('draft');
    expect(practiceNote(LIST, 'c-old')).toContain('archived');
    expect(practiceNote(LIST, 'gone')).toContain('not in Labs');
    expect(practiceNote([ch('p', 'P', 't', 'published', false)], 'p')).toContain('draft');   // status published but no published copy yet
  });
});
