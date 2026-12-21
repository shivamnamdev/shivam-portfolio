import { test, expect } from '@playwright/test';
import { tokenize, tokenizeLine, typedPrefix } from '../../lib/codeHighlight';

// Unit level: the colouring and typing of the home page lab (SCP-170). No browser, no network.
const CODE = 'name = "Aisha"\nprint("Hello,", name)';

test.describe('Home lab code colouring @unit', () => {
  test('[CHL-UNIT-001] the tokens always join back to the line', () => {
    for (const line of ['name = "Aisha"', 'print("Hello,", name)', '', '   ', 'x = "unfinished', 'a = "b" + "c"', 'print()']) {
      expect(tokenizeLine(line).map((t) => t.text).join('')).toBe(line);
    }
  });

  test('[CHL-UNIT-002] strings, built-in calls and the assigned name get their own kind', () => {
    const [first, second] = tokenize(CODE);
    expect(first.find((t) => t.text === 'name')?.kind).toBe('name');
    expect(first.find((t) => t.text === '"Aisha"')?.kind).toBe('string');
    expect(second.find((t) => t.text === 'print')?.kind).toBe('name');
    expect(second.find((t) => t.text === '"Hello,"')?.kind).toBe('string');
  });

  test('[CHL-UNIT-003] an unfinished string is already a string, so typing looks right', () => {
    const t = tokenizeLine('print("Hel');
    expect(t[t.length - 1]).toEqual({ text: '"Hel', kind: 'string' });
  });

  test('[CHL-UNIT-004] text that only looks like code is not coloured: markup stays plain text', () => {
    const t = tokenizeLine('<b>print</b>');
    expect(t.map((x) => x.text).join('')).toBe('<b>print</b>');
    expect(t.find((x) => x.text === 'b')?.kind).toBe('plain');
  });

  test('[CHL-UNIT-005] typedPrefix keeps the first characters and never goes past the ends', () => {
    expect(typedPrefix(CODE, 0)).toBe('');
    expect(typedPrefix(CODE, 4)).toBe('name');
    expect(typedPrefix(CODE, CODE.length)).toBe(CODE);
    expect(typedPrefix(CODE, CODE.length + 50)).toBe(CODE);
    expect(typedPrefix(CODE, -3)).toBe('');
  });

  test('[CHL-UNIT-006] a line break between the lines survives tokenising', () => {
    expect(tokenize(typedPrefix(CODE, 15)).length).toBe(2);
    expect(tokenize('')).toEqual([[]]);
  });
});
