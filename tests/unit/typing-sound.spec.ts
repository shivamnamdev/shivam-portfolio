import { test, expect } from '@playwright/test';
import { MIN_GAP_MS, TYPE_FROM, TYPE_TO, keystrokeDue, typedChars } from '../../lib/typingSound';

test.describe('Home intro typing sound', () => {
  test('[TYPE-UNIT-001] nothing is typed before the headline starts', () => {
    expect(typedChars(0, 60)).toBe(0);
    expect(typedChars(TYPE_FROM, 60)).toBe(0);
    expect(typedChars(-1, 60)).toBe(0);
  });
  test('[TYPE-UNIT-002] characters follow the scroll and stop at the full headline', () => {
    expect(typedChars((TYPE_FROM + TYPE_TO) / 2 + 0.001, 60)).toBe(30);
    expect(typedChars(TYPE_TO, 60)).toBe(60);
    expect(typedChars(1, 60)).toBe(60);
  });
  test('[TYPE-UNIT-003] a click is due for a new character after the minimum gap', () => {
    expect(keystrokeDue(4, 5, 1000, 1000 - MIN_GAP_MS)).toBe(true);
    expect(keystrokeDue(4, 5, 1000, 1000 - MIN_GAP_MS + 1)).toBe(false);
  });
  test('[TYPE-UNIT-004] no click while standing still or scrolling back up', () => {
    expect(keystrokeDue(5, 5, 1000, 0)).toBe(false);
    expect(keystrokeDue(5, 3, 1000, 0)).toBe(false);
  });
});
