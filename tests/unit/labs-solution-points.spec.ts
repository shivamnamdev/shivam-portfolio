import { test, expect } from '@playwright/test';
import {
  FREE_SOLUTIONS_PER_TRACK, SOLUTION_PRICE, accessMessage, pointsBalance, pointsEarned, solutionAccess, unlockOutcome, type AccessInput,
} from '../../lib/labs/solutionPoints';
import { XP_PER_ASSIGNMENT, XP_PER_VIDEO, courseXp } from '../../lib/xp';
import { solutionAnswer } from '../../lib/labs/learnerView';
import type { ChallengeBody } from '../../lib/labs/types';

// Solutions: 2 free per track, then bought with points (docs/architecture/labs-open-and-solution-points.md).
const base: AccessInput = { signedIn: true, submitted: true, available: true, unlocked: false, freeUsedInTrack: 0, balance: 0 };
const at = (over: Partial<AccessInput>) => solutionAccess({ ...base, ...over });

test.describe('Labs solution points @unit', () => {
  test('[LABSOL-UNIT-001] the owner decisions: 2 free per track, then 30 points; course XP is 10 a video and 50 an assignment', () => {
    expect(FREE_SOLUTIONS_PER_TRACK).toBe(2);
    expect(SOLUTION_PRICE).toBe(30);
    expect([XP_PER_VIDEO, XP_PER_ASSIGNMENT]).toEqual([10, 50]);
    expect(courseXp(3, 2)).toBe(130);
    expect(courseXp(0, 0)).toBe(0);
    expect(courseXp(-4, 1.7)).toBe(50);      // junk counts are never negative or fractional
  });

  test('[LABSOL-UNIT-002] refusals come first: signed out, then not available, then submit first', () => {
    expect(at({ signedIn: false, unlocked: true, balance: 999 })).toEqual({ state: 'signed-out' });
    expect(at({ available: false, unlocked: true })).toEqual({ state: 'unavailable' });
    expect(at({ submitted: false, balance: 999 })).toEqual({ state: 'submit-first' });
  });

  test('[LABSOL-UNIT-003] an opened solution stays opened, whatever the points or the free count', () => {
    expect(at({ unlocked: true, freeUsedInTrack: 9, balance: 0 })).toEqual({ state: 'unlocked' });
    expect(at({ unlocked: true, submitted: false })).toEqual({ state: 'unlocked' });   // opened before: never asked again
  });

  test('[LABSOL-UNIT-004] free: 2 left, then 1 left, then none at exactly 2 used', () => {
    expect(at({ freeUsedInTrack: 0 })).toEqual({ state: 'free', freeLeft: 2 });
    expect(at({ freeUsedInTrack: 1 })).toEqual({ state: 'free', freeLeft: 1 });
    expect(at({ freeUsedInTrack: 2, balance: 0 })).toEqual({ state: 'short', price: 30, balance: 0 });
    expect(at({ freeUsedInTrack: -3 })).toEqual({ state: 'free', freeLeft: 2 });       // junk is 0 used
  });

  test('[LABSOL-UNIT-005] after the free ones: buy at a balance equal to the price, short one point below it', () => {
    expect(at({ freeUsedInTrack: 2, balance: 30 })).toEqual({ state: 'buy', price: 30, balance: 30 });
    expect(at({ freeUsedInTrack: 5, balance: 140 })).toEqual({ state: 'buy', price: 30, balance: 140 });
    expect(at({ freeUsedInTrack: 2, balance: 29 })).toEqual({ state: 'short', price: 30, balance: 29 });
    expect(at({ freeUsedInTrack: 2, balance: NaN })).toEqual({ state: 'short', price: 30, balance: 0 });
  });

  test('[LABSOL-UNIT-006] balance = course XP + best lab scores - spent, never below 0', () => {
    expect(pointsEarned(130, [10, 25, 0])).toBe(165);
    expect(pointsEarned(-5, [-10, 7.9])).toBe(7);
    expect(pointsBalance(130, [10, 25], [0, 0, 30])).toBe(135);
    expect(pointsBalance(0, [10], [30])).toBe(0);
    expect(pointsBalance(0, [], [])).toBe(0);
  });

  test('[LABSOL-UNIT-007] the database answer: an unlock, a refusal for points, anything else an error (never an unlock)', () => {
    expect(unlockOutcome({ unlocked: true, cost: 0, already: false })).toEqual({ ok: true, cost: 0, already: false });
    expect(unlockOutcome({ unlocked: true, cost: 30, already: true })).toEqual({ ok: true, cost: 30, already: true });
    expect(unlockOutcome({ refused: 'points', balance: 12.5 })).toEqual({ ok: false, balance: 12 });
    for (const junk of [null, undefined, 'yes', [], {}, { unlocked: 'true', cost: 0 }, { unlocked: true, cost: -1 }, { unlocked: true }, { refused: 'other', balance: 1 }]) {
      expect(unlockOutcome(junk), JSON.stringify(junk)).toEqual({ ok: false, error: true });
    }
  });

  test('[LABSOL-UNIT-008] the Solution tab words name the price and the balance', () => {
    expect(accessMessage({ state: 'submit-first' })).toContain('Submit your own answer first');
    expect(accessMessage({ state: 'free', freeLeft: 1 })).toBe('Free: 1 of 2 free solutions left in this track.');
    expect(accessMessage({ state: 'buy', price: 30, balance: 140 })).toBe('This solution costs 30 points. You have 140.');
    expect(accessMessage({ state: 'short', price: 30, balance: 10 })).toContain('You need 30 points, you have 10.');
    expect(accessMessage({ state: 'unlocked' })).toBe('');
  });

  test('[LABSOL-UNIT-009] the solution sent once opened: code for python, commands for git and linux, the explanation when there is one', () => {
    const b = (solution: ChallengeBody['solution']) => ({ solution } as ChallengeBody);
    expect(solutionAnswer('python', b({ code: 'print(1)' }))).toEqual({ code: 'print(1)' });
    expect(solutionAnswer('git', b({ commands: ['git init'], explanationMd: 'Why' }))).toEqual({ commands: ['git init'], explanationMd: 'Why' });
    expect(solutionAnswer('linux', b({ commands: ['ls'] }))).toEqual({ commands: ['ls'] });
  });
});
