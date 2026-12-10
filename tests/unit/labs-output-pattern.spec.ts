import { test, expect } from '@playwright/test';
import { MAX_PATTERN_LINE, MAX_PLACEHOLDERS, matchPattern, parsePattern } from '../../lib/labs/outputPattern';
import { compareOutput } from '../../lib/labs/evaluate';
import { challengeProblems } from '../../lib/labs/schema';
import { runPythonChecks } from '../../lib/labs/runPython';
import type { PythonCheck } from '../../lib/labs/types';

const T = '{name} {age:int}\n{name} is {age:int} years old';
const check = (expected: string): PythonCheck => ({ id: 's1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', expected, compare: 'pattern' });
const message = (t: string) => { const p = parsePattern(t); return p.ok ? '' : p.message; };

test.describe('Labs pattern compare (SCP-142)', () => {
  test('[LABPAT-UNIT-001] any name and number pass; a repeated name must keep its value', () => {
    expect(matchPattern('Asha 21\nAsha is 21 years old\n', T)).toBe(true);
    expect(matchPattern('Ravi Kumar 30\nRavi Kumar is 30 years old', T)).toBe(true);
    expect(matchPattern('Asha 21\nRavi is 21 years old', T)).toBe(false);
    expect(matchPattern('Asha 21\nAsha is 22 years old', T)).toBe(false);
    expect(matchPattern('Asha 21\nAsha is 21 years old\nextra', T)).toBe(false);
    expect(matchPattern('Asha 21', T)).toBe(false);
  });

  test('[LABPAT-UNIT-002] types: int, number, text and any', () => {
    for (const v of ['0', '-7', '+12']) expect(matchPattern(v, '{n:int}')).toBe(true);
    for (const v of ['1.5', 'x', '']) expect(matchPattern(v, '{n:int}')).toBe(false);
    for (const v of ['2', '2.5', '.5', '-3.', '1e3']) expect(matchPattern(v, '{n:number}')).toBe(true);
    expect(matchPattern('2.5.1', '{n:number}')).toBe(false);
    expect(matchPattern('a', '{x}')).toBe(true);
    expect(matchPattern('Name: ', 'Name: {x}')).toBe(false);          // a value cannot be empty
    expect(matchPattern('a\nb', '{any}\n{any}')).toBe(true);           // each {any} may differ
    expect(matchPattern('Hi Asha!', 'Hi {x}!')).toBe(true);
    expect(matchPattern('hi Asha!', 'Hi {x}!')).toBe(false);           // other text must match, case included
  });

  test('[LABPAT-UNIT-003] regex characters are literal, {{ }} are braces, line ends and outer blank lines are ignored, long lines fail', () => {
    expect(matchPattern('(a+b)*2 = 10 $', '(a+b)*2 = {n:int} $')).toBe(true);
    expect(matchPattern('{Asha}', '{{{name}}}')).toBe(true);
    expect(matchPattern('\r\nTotal: 5   \r\n\r\n', 'Total: {n:int}')).toBe(true);
    expect(matchPattern('x'.repeat(MAX_PATTERN_LINE), '{x}')).toBe(true);
    expect(matchPattern('x'.repeat(MAX_PATTERN_LINE + 1), '{x}')).toBe(false);
    expect(compareOutput('Asha', '{name}', 'pattern')).toBe(true);
  });

  test('[LABPAT-UNIT-004] bad templates are refused with a plain message', () => {
    expect(message('{n:float}')).toContain('unknown type');
    expect(message('a { b')).toContain('not a placeholder');
    expect(message('a } b')).toContain('not a placeholder');
    expect(message('{a}{b}')).toContain('between');
    expect(message('{a:int} {a:text}')).toContain('two types');
    expect(message(Array(MAX_PLACEHOLDERS + 1).fill('{any}').join(' '))).toContain('at most');
    expect(message('{n:constructor}')).toContain('unknown type');
    expect(challengeProblems('python', { checks: [check('{n:float}')] }).checks).toContain('Sample 1');
    expect(challengeProblems('python', { checks: [check(T)] })).toEqual({});
  });

  test('[LABPAT-UNIT-005] the Python grader agrees with the TypeScript judge on the same cases', async () => {
    const cases: [string, string][] = [
      ['print("Asha 21")\nprint("Asha is 21 years old")', T], ['print("Asha 21")\nprint("Ravi is 21 years old")', T],
      ['print("(a+b)*2 = 10 $")', '(a+b)*2 = {n:int} $'], ['print("{Asha}")', '{{{name}}}'], ['print("नाम 5   ")\nprint()', '{x} {n:int}'],
      [`print("x" * ${MAX_PATTERN_LINE + 1})`, '{x}'], ['print("१२")', '{n:int}'],
    ];
    for (const [code, expected] of cases) {
      const r = await runPythonChecks(code, [check(expected)]);
      expect(r.status).toBe('ok');
      const printed = r.status === 'ok' ? r.results[0].actual ?? '' : '';
      expect(r.status === 'ok' && r.results[0].pass, `${code} / ${expected}`).toBe(matchPattern(printed, expected));
    }
  });
});
