import { test, expect } from '@playwright/test';
import { pickHomeCohorts, type HomeCohortInput } from '../../lib/homeCohorts';

// Unit level: which courses the home page shows and in which group (SCP-136, recorded-first since SCP-138). No database, no network.
const c = (slug: string, extra: Partial<HomeCohortInput> = {}): HomeCohortInput => ({ slug, title: slug.toUpperCase(), enrollmentClosed: false, ...extra });
const slugs = (list: HomeCohortInput[]) => list.map((x) => x.slug);
const rec = { format: 'recorded' as const };

test.describe('Home page courses @unit', () => {
  test('[HOME-UNIT-001] open courses are split by format; closed ones go to the upcoming lists', () => {
    const r = pickHomeCohorts([c('r1', rec), c('l1', { format: 'live' }), c('r2', { ...rec, enrollmentClosed: true }), c('l2', { enrollmentClosed: true })]);
    expect(slugs(r.recorded)).toEqual(['r1']);
    expect(slugs(r.live)).toEqual(['l1']);
    expect(slugs(r.upcomingRecorded)).toEqual(['r2']);
    expect(slugs(r.upcomingLive)).toEqual(['l2']);
  });

  test('[HOME-UNIT-002] a course without a format counts as live; catalog order is kept inside each group', () => {
    const r = pickHomeCohorts([c('rec1', rec), c('live1', { format: 'live' }), c('rec2', rec), c('nofmt')]);
    expect(slugs(r.recorded)).toEqual(['rec1', 'rec2']);
    expect(slugs(r.live)).toEqual(['live1', 'nofmt']);
  });

  test('[HOME-UNIT-003] unlisted courses are never shown, open or closed; a missing listed flag means listed', () => {
    const r = pickHomeCohorts([c('hidden', { listed: false }), c('hiddenClosed', { listed: false, enrollmentClosed: true }), c('shown')]);
    expect(slugs(r.live)).toEqual(['shown']);
    expect([...r.recorded, ...r.upcomingLive, ...r.upcomingRecorded]).toEqual([]);
  });

  test('[HOME-UNIT-004] a hidden slug (the QA fixture) is left out', () => {
    const r = pickHomeCohorts([c('qa-checkout-sandbox', rec), c('real', rec)], (s) => s === 'qa-checkout-sandbox');
    expect(slugs(r.recorded)).toEqual(['real']);
  });

  test('[HOME-UNIT-005] next is the first open recorded course, with its status text trimmed, even when a live cohort is listed first', () => {
    const r = pickHomeCohorts([c('live', { format: 'live' }), c('rec', { ...rec, statusText: '  Start any time ' })]);
    expect(r.next).toEqual({ slug: 'rec', title: 'REC', statusText: 'Start any time' });
  });

  test('[HOME-UNIT-006] next falls back to an open live cohort when no recorded course is open', () => {
    const r = pickHomeCohorts([c('rec', { ...rec, enrollmentClosed: true }), c('live', { format: 'live' })]);
    expect(r.next).toEqual({ slug: 'live', title: 'LIVE', statusText: '' });
  });

  test('[HOME-UNIT-007] nothing open: both open groups are empty and next is null', () => {
    const r = pickHomeCohorts([c('a', { enrollmentClosed: true }), c('b', { ...rec, enrollmentClosed: true })]);
    expect(r.recorded).toEqual([]);
    expect(r.live).toEqual([]);
    expect(r.next).toBeNull();
    expect(slugs(r.upcomingLive)).toEqual(['a']);
    expect(slugs(r.upcomingRecorded)).toEqual(['b']);
  });

  test('[HOME-UNIT-008] an empty catalog gives empty lists and the input is not changed', () => {
    expect(pickHomeCohorts([])).toEqual({ recorded: [], live: [], upcomingRecorded: [], upcomingLive: [], next: null });
    const input = [c('live'), c('rec', rec)];
    pickHomeCohorts(input);
    expect(slugs(input)).toEqual(['live', 'rec']);
  });
});
