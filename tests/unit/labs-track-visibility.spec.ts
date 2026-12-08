import { test, expect } from '@playwright/test';
import { challengeTrackNote, trackChallengesNote } from '../../lib/adminUi/labs';

// SCP-144: /labs shows a challenge only when it and its track are both published; the admin editor says when the track hides the work.
test.describe('Labs track visibility notes (SCP-144) @unit', () => {
  test('[LABV-UNIT-001] the challenge editor warns when the track is not published, and only then', () => {
    expect(challengeTrackNote('draft', 'py-practice', 'published')).toBe('Learners cannot see this challenge on /labs yet: its track "py-practice" is a draft. Publish the track on the Labs page.');
    expect(challengeTrackNote('archived', 'py-practice', 'published')).toContain('is archived');
    expect(challengeTrackNote('draft', 'py-practice', 'draft')).toBe('Publishing this challenge is not enough: its track "py-practice" is a draft, so learners see it only once the track is published too.');
    expect(challengeTrackNote('published', 'py-practice', 'published')).toBeNull();
    expect(challengeTrackNote('published', 'py-practice', 'draft')).toBeNull();
    expect(challengeTrackNote('draft', 'py-practice', 'archived')).toBeNull();          // an archived challenge is hidden on purpose
    expect(challengeTrackNote(undefined, 'py-practice', 'published')).toBeNull();       // track not loaded (yet): say nothing rather than guess
    expect(challengeTrackNote(null, 'py-practice', 'published')).toBeNull();
  });

  test('[LABV-UNIT-002] the track panel says when published challenges wait for the track, or a published track has nothing to show', () => {
    expect(trackChallengesNote('draft', 13)).toBe('13 published challenges wait for this track: learners see none of them on /labs until you publish the track.');
    expect(trackChallengesNote('draft', 1)).toBe('1 published challenge waits for this track: learners see none of them on /labs until you publish the track.');
    expect(trackChallengesNote('archived', 2)).toContain('2 published challenges wait');
    expect(trackChallengesNote('draft', 0)).toBeNull();
    expect(trackChallengesNote('published', 3)).toBeNull();
    expect(trackChallengesNote('published', 0)).toBe('This track is published but has no published challenge, so /labs does not show it yet.');
  });
});
