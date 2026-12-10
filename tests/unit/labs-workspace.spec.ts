import { test, expect } from '@playwright/test';
import { SPLIT, clampSplit, neighbours, readSplit, splitAfterKey, splitFromPointer, codeToShow } from '../../lib/labs/workspace';

// The challenge page's workspace (docs/architecture/labs-challenge-layout.md section 4).
test.describe('Labs challenge workspace @unit', () => {
  test('[LABWS-UNIT-001] the question panel stays between 25% and 65%; junk gives the start width', () => {
    expect(SPLIT).toMatchObject({ min: 25, max: 65, start: 40 });
    expect(clampSplit(40)).toBe(40);
    expect(clampSplit(10)).toBe(25);
    expect(clampSplit(90)).toBe(65);
    expect(clampSplit(25)).toBe(25);
    expect(clampSplit(65)).toBe(65);
    expect(clampSplit(33.333)).toBe(33.3);
    expect(clampSplit(NaN)).toBe(40);
    expect(clampSplit(Infinity)).toBe(40);
  });

  test('[LABWS-UNIT-002] dragging: the pointer position inside the workspace gives the share, kept within the limits', () => {
    expect(splitFromPointer(500, 100, 1000)).toBe(40);
    expect(splitFromPointer(100, 100, 1000)).toBe(25);          // at the left edge
    expect(splitFromPointer(5000, 100, 1000)).toBe(65);         // past the right edge
    expect(splitFromPointer(600, 100, 1000)).toBe(50);
    expect(splitFromPointer(600, 100, 0)).toBe(40);             // nothing measured yet
  });

  test('[LABWS-UNIT-003] the remembered width is read back safely', () => {
    expect(readSplit(null)).toBe(40);
    expect(readSplit('55')).toBe(55);
    expect(readSplit(' 47.5 ')).toBe(47.5);
    expect(readSplit('99')).toBe(65);
    expect(readSplit('0')).toBe(25);
    for (const junk of ['', 'abc', '-10', '1e3', '50%', '{"x":1}', 'NaN']) expect(readSplit(junk), junk).toBe(40);
  });

  test('[LABWS-UNIT-004] divider keys: arrows by 5, Home and End to the limits, other keys ignored', () => {
    expect(splitAfterKey(40, 'ArrowLeft')).toBe(35);
    expect(splitAfterKey(40, 'ArrowRight')).toBe(45);
    expect(splitAfterKey(27, 'ArrowLeft')).toBe(25);
    expect(splitAfterKey(63, 'ArrowRight')).toBe(65);
    expect(splitAfterKey(40, 'Home')).toBe(25);
    expect(splitAfterKey(40, 'End')).toBe(65);
    expect(splitAfterKey(40, 'Enter')).toBeNull();
    expect(splitAfterKey(40, 'ArrowUp')).toBeNull();
  });

  test('[LABWS-UNIT-005] the ‹ › arrows: previous and next question of the track, none at the ends or for an unknown one', () => {
    const t = { challenges: [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }] };
    expect(neighbours(t, 'a')).toEqual({ prev: null, next: 'b' });
    expect(neighbours(t, 'b')).toEqual({ prev: 'a', next: 'c' });
    expect(neighbours(t, 'c')).toEqual({ prev: 'b', next: null });
    expect(neighbours(t, 'zzz')).toEqual({ prev: null, next: null });
    expect(neighbours({ challenges: [{ slug: 'only' }] }, 'only')).toEqual({ prev: null, next: null });
    expect(neighbours(null, 'a')).toEqual({ prev: null, next: null });
  });

  test('[LABWS-UNIT-006] the editor text on load: saved code, else the starter; a reload keeps what the learner has, even nothing (SCP-147)', () => {
    expect(codeToShow(false, '', 'print(1)', '# start')).toBe('print(1)');
    expect(codeToShow(false, '', null, '# start')).toBe('# start');
    expect(codeToShow(false, '', '', '# start')).toBe('# start');       // a new visit with nothing saved
    expect(codeToShow(true, '', '', '# start')).toBe('');
    expect(codeToShow(true, 'x = 2', 'print(1)', '# start')).toBe('x = 2');
  });
});
