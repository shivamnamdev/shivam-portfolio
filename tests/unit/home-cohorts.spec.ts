import { test, expect } from '@playwright/test';
import { pickHomeCohorts, type HomeCohortInput } from '../../lib/homeCohorts';

// Unit level: which cohorts the new home page shows (home redesign, /preview/home). No database, no network.
const c = (slug: string, extra: Partial<HomeCohortInput> = {}): HomeCohortInput => ({ slug, title: slug.toUpperCase(), enrollmentClosed: false, ...extra });
const slugs = (list: HomeCohortInput[]) => list.map((x) => x.slug);

test.describe('Home page cohorts @unit', () => {
  test('[HOME-UNIT-001] open cohorts are shown, closed ones go to upcoming', () => {
    const r = pickHomeCohorts([c('a'), c('b', { enrollmentClosed: true }), c('d')]);
    expect(slugs(r.open)).toEqual(['a', 'd']);
    expect(slugs(r.upcoming)).toEqual(['b']);
  });

  test('[HOME-UNIT-002] live cohorts come before recorded courses, catalog order kept inside each group', () => {
    const r = pickHomeCohorts([c('rec1', { format: 'recorded' }), c('live1', { format: 'live' }), c('rec2', { format: 'recorded' }), c('nofmt')]);
    expect(slugs(r.open)).toEqual(['live1', 'nofmt', 'rec1', 'rec2']);
  });

  test('[HOME-UNIT-003] unlisted courses are never shown, open or closed; a missing listed flag means listed', () => {
    const r = pickHomeCohorts([c('hidden', { listed: false }), c('hiddenClosed', { listed: false, enrollmentClosed: true }), c('shown')]);
    expect(slugs(r.open)).toEqual(['shown']);
    expect(r.upcoming).toEqual([]);
  });

  test('[HOME-UNIT-004] a hidden slug (the QA fixture) is left out', () => {
    const r = pickHomeCohorts([c('qa-checkout-sandbox'), c('real')], (s) => s === 'qa-checkout-sandbox');
    expect(slugs(r.open)).toEqual(['real']);
  });

  test('[HOME-UNIT-005] next is the first open live cohort, with its status text trimmed', () => {
    const r = pickHomeCohorts([c('rec', { format: 'recorded' }), c('live', { format: 'live', statusText: '  Starts 12 Jan ' })]);
    expect(r.next).toEqual({ slug: 'live', title: 'LIVE', statusText: 'Starts 12 Jan' });
  });

  test('[HOME-UNIT-006] next falls back to an open recorded course when no live cohort is open', () => {
    const r = pickHomeCohorts([c('live', { enrollmentClosed: true }), c('rec', { format: 'recorded' })]);
    expect(r.next).toEqual({ slug: 'rec', title: 'REC', statusText: '' });
  });

  test('[HOME-UNIT-007] nothing open: open is empty and next is null (the page shows the "next batch soon" state)', () => {
    const r = pickHomeCohorts([c('a', { enrollmentClosed: true }), c('b', { enrollmentClosed: true })]);
    expect(r.open).toEqual([]);
    expect(r.next).toBeNull();
    expect(slugs(r.upcoming)).toEqual(['a', 'b']);
  });

  test('[HOME-UNIT-008] an empty catalog gives empty lists and does not change its input', () => {
    expect(pickHomeCohorts([])).toEqual({ open: [], upcoming: [], next: null });
    const input = [c('rec', { format: 'recorded' }), c('live')];
    pickHomeCohorts(input);
    expect(slugs(input)).toEqual(['rec', 'live']);
  });
});
