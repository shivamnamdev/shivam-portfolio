import { test, expect } from '@playwright/test';
import { splitDayTitle } from '../../lib/labs/dayTitle';
import { catalogView } from '../../lib/labs/learner';
import { learnerChallenge } from '../../lib/labs/learnerView';
import { trackTables } from '../../lib/labs/catalogTabs';
import type { ChallengeBody } from '../../lib/labs/types';

const body = (title: string, order: number): ChallengeBody => ({
  title, order, difficulty: 'easy', points: 2, open: false, tags: [], statementMd: 'x', starter: { code: '' }, checks: [], hints: [], solution: { code: '' },
});

test.describe('Lab titles without the course day @unit', () => {
  test('[LABTITLE-UNIT-001] the "Day NN.MM:" prefix is split off; other titles stay as they are', () => {
    expect(splitDayTitle('Day 09.01: Count even numbers')).toEqual({ day: 9, title: 'Count even numbers' });
    expect(splitDayTitle('day 12 - A triangle')).toEqual({ day: 12, title: 'A triangle' });
    expect(splitDayTitle('Day 5: Ages')).toEqual({ day: 5, title: 'Ages' });
    expect(splitDayTitle('Days between two dates')).toEqual({ day: null, title: 'Days between two dates' });
    expect(splitDayTitle('Print the day: Monday')).toEqual({ day: null, title: 'Print the day: Monday' });
    expect(splitDayTitle('Day 3 challenge')).toEqual({ day: 3, title: 'Day 3 challenge' });       // no separator: left alone
    expect(splitDayTitle('Day 04.01:')).toEqual({ day: 4, title: 'Day 04.01:' });                 // nothing would be left
  });

  test('[LABTITLE-UNIT-002] the list sends the short title and the day, keeps the stored order, and still groups by day', () => {
    const tracks = [{ slug: 't', status: 'published', doc: { title: 'T', kind: 'python' as const } }];
    const row = (slug: string, title: string, order: number) => ({ slug, status: 'published', version: 1, doc: { trackSlug: 't', kind: 'python' as const, published: body(title, order) } });
    const [track] = catalogView(tracks, [row('b', 'Day 02.01: Bee', 201), row('a', 'Day 01.01: Zed', 101), row('c', 'No day here', 900)]);
    expect(track.challenges.map((c) => [c.title, c.day])).toEqual([['Zed', 1], ['Bee', 2], ['No day here', undefined]]);
    expect(trackTables(track).map((t) => t.label)).toEqual(['Day 01', 'Day 02', 'More questions']);
  });

  test('[LABTITLE-UNIT-003] the lab page gets the short title', () => {
    expect(learnerChallenge('a', 't', 'python', body('Day 26.02: Savings account', 1)).title).toBe('Savings account');
  });
});
