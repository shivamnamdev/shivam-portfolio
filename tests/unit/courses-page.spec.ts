import { test, expect } from '@playwright/test';
import { catalogTabs, tabFromHash } from '../../lib/coursesPage';

// Unit level: what each tab of /courses holds. No database, no network.
const c = (slug: string, enrollmentClosed: boolean, format?: 'live' | 'recorded') => ({ slug, enrollmentClosed, format });
const slugs = (l: { slug: string }[]) => l.map((x) => x.slug);

test.describe('Courses page tabs @unit', () => {
  test('[CPAGE-UNIT-001] open courses come first, catalog order kept inside each part', () => {
    const r = catalogTabs([c('a', true), c('b', false, 'recorded'), c('d', true, 'recorded'), c('e', false, 'live')]);
    expect(slugs(r.all)).toEqual(['b', 'e', 'a', 'd']);
  });
  test('[CPAGE-UNIT-002] live cohorts: live and unmarked courses, never recorded ones', () => {
    const r = catalogTabs([c('rec', false, 'recorded'), c('live', true, 'live'), c('nofmt', false)]);
    expect(slugs(r.live)).toEqual(['nofmt', 'live']);
  });
  test('[CPAGE-UNIT-003] an empty catalog gives empty tabs; the input is not changed', () => {
    expect(catalogTabs([])).toEqual({ all: [], live: [] });
    const input = [c('a', true), c('b', false)];
    catalogTabs(input);
    expect(slugs(input)).toEqual(['a', 'b']);
  });
  test('[CPAGE-UNIT-004] the hash names the tab', () => {
    expect(tabFromHash('#paths')).toBe('paths');
    expect(tabFromHash('#live')).toBe('live');
    expect(tabFromHash('courses')).toBe('courses');
  });
  test('[CPAGE-UNIT-005] no hash or an unknown one opens Courses', () => {
    for (const h of ['', '#', '#nope', '#PATHS', '#paths/extra']) expect(tabFromHash(h), h).toBe('courses');
  });
});
