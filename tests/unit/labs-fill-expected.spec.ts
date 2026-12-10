import { test, expect } from '@playwright/test';
import { emptyCheckRow, fillExpected, fillRunChecks, fillSummary, type CheckRow } from '../../lib/adminUi/labs';
import { runPythonChecks } from '../../lib/labs/runPython';

const row = (id: string, patch: Partial<CheckRow> = {}): CheckRow => ({ ...emptyCheckRow('stdout', id), name: id, ...patch });
const CODE = 'def double(n):\n    return n * 2\n\ntry:\n    n = input("Number: ")\n    print(double(int(n)))\nexcept EOFError:\n    pass';

test.describe('LABFILL fill expected output @regression', () => {
  test('[LABFILL-UNIT-001] only output and function tests are run; a pattern is not', () => {
    const rows = [row('t1'), row('t2', { compare: 'pattern', expected: '{n:int}' }), row('t3', { kind: 'call', call: 'double(2)' }), row('t4', { kind: 'code' })];
    expect(fillRunChecks(rows).map((c) => c.id)).toEqual(['t1', 't3']);
  });

  test('[LABFILL-UNIT-002] the real grader fills printed output without the input prompt, and return values', async () => {
    const rows = [row('t1', { stdin: '4' }), row('t2', { kind: 'call', call: 'double("ab")' }), row('t3', { stdin: '4', expected: '8' })];
    const run = await runPythonChecks(CODE, fillRunChecks(rows));
    if (run.status !== 'ok') throw new Error(run.status);
    const done = fillExpected(rows, run.results);
    expect(done.rows.map((r) => r.expected)).toEqual(['8', "'abab'", '8']);
    expect(done.changed).toEqual(['t1', 't2']);
    expect(done.same).toEqual(['t3']);
  });

  test('[LABFILL-UNIT-003] an error, a missing result, a pattern and cut output keep the old value and say why', async () => {
    const rows = [row('t1', { stdin: 'x', expected: 'old' }), row('t2', { compare: 'pattern', expected: '{a}' }), row('t3', { expected: 'old' })];
    const run = await runPythonChecks(CODE, fillRunChecks(rows.slice(0, 1)));
    if (run.status !== 'ok') throw new Error(run.status);
    const done = fillExpected(rows, run.results);
    expect(done.rows).toEqual(rows);
    expect(done.skipped.map((s) => s.reason)).toEqual([expect.stringContaining('ValueError'), expect.stringContaining('pattern'), 'it did not run']);
    const cut = fillExpected([row('t1', { expected: 'old' })], [{ id: 't1', pass: false, actual: 'a'.repeat(2000) }]);
    expect(cut.rows[0].expected).toBe('old');
    expect(cut.skipped[0].reason).toContain('too long');
  });

  test('[LABFILL-UNIT-004] exact compare keeps the final newline; output that ends in brackets is not an error', () => {
    const results = [{ id: 't1', pass: false, actual: '[1, 2]\n' }];
    expect(fillExpected([row('t1', { compare: 'exact' })], results).rows[0].expected).toBe('[1, 2]\n');
    expect(fillExpected([row('t1')], results).rows[0].expected).toBe('[1, 2]');
    expect(fillSummary(fillExpected([], []))).toBe('There is no output or function test to fill.');
  });

  test('[LABPROMPT-UNIT-001] the text inside input() is not part of the judged output; printed text still is', async () => {
    const checks = [{ id: 't1', name: 'Sum', visibility: 'sample' as const, kind: 'stdout' as const, stdin: '2\n3', expected: '5', compare: 'exact' as const }];
    const verdict = async (code: string) => {
      const run = await runPythonChecks(code, [{ ...checks[0], compare: 'trim' }]);
      return run.status === 'ok' && run.results[0].pass;
    };
    expect(await verdict('a = int(input("First: "))\nb = int(input("Second: "))\nprint(a + b)')).toBe(true);
    expect(await verdict('a = int(input())\nb = int(input())\nprint(a + b)')).toBe(true);
    expect(await verdict('a = int(input())\nb = int(input())\nprint("Sum:", a + b)')).toBe(false);
  });
});
