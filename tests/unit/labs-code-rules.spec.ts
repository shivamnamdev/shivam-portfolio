import { test, expect } from '@playwright/test';
import { runPythonChecks } from '../../lib/labs/runPython';
import { challengeProblems, codeRule } from '../../lib/labs/schema';
import { scoreChecks } from '../../lib/labs/evaluate';
import { codeRuleFailure, describeCodeRule } from '../../lib/labs/describe';
import { learnerResult } from '../../lib/labs/learnerView';
import { codeRuleFormToJson, codeRuleToForm } from '../../lib/adminUi/labs';
import type { CodeRule, PythonCheck } from '../../lib/labs/types';

const check = (rule: CodeRule, id = 'r1'): PythonCheck => ({ id, name: 'Rule', visibility: 'sample', kind: 'code', rule });
const out: PythonCheck = { id: 's1', name: 'Out', visibility: 'sample', kind: 'stdout', expected: '1', compare: 'trim' };
async function verdicts(code: string, rules: CodeRule[]) {
  const r = await runPythonChecks(code, rules.map((x, i) => check(x, `r${i}`)));
  expect(r.status).toBe('ok');
  return r.status === 'ok' ? r.results.map((x) => x.pass) : [];
}

test.describe('Labs code rules (SCP-142)', () => {
  test('[LABCODE-UNIT-001] constructs: used and avoided', async () => {
    const code = 'def f(n):\n    return f(n - 1) if n else 0\nfor i in range(2):\n    if i:\n        print(f"{i}")\nx = [i for i in range(3)]\n';
    const uses = (construct: any): CodeRule => ({ type: 'uses', construct });
    expect(await verdicts(code, ['for', 'loop', 'if', 'def', 'recursion', 'comprehension', 'f-string', 'while', 'class', 'try'].map(uses)))
      .toEqual([true, true, true, true, true, true, true, false, false, false]);
    expect(await verdicts(code, [{ type: 'avoids', construct: 'while' }, { type: 'avoids', construct: 'for' }])).toEqual([true, false]);
    expect(await verdicts('# for loop\nprint("for i in x: while")\n', [uses('loop')])).toEqual([false]);       // words are not constructs
    expect(await verdicts('def g():\n    h.g()\n', [uses('recursion')])).toEqual([false]);                      // another object's method
  });

  test('[LABCODE-UNIT-002] functions, calls, imports and printed variables', async () => {
    const code = 'import math\nfrom os import path\ndef is_even(n):\n    return n % 2 == 0\nage = 30\nitems = [2, 1]\nitems.sort()\nprint(age, is_even(age))\n';
    expect(await verdicts(code, [
      { type: 'defines-function', name: 'is_even' }, { type: 'defines-function', name: 'is_even', params: 1 }, { type: 'defines-function', name: 'is_even', params: 2 },
      { type: 'defines-function', name: 'is_odd' }, { type: 'calls', name: 'sort' }, { type: 'calls', name: 'sum' }, { type: 'never-calls', name: 'sort' },
      { type: 'never-calls', name: 'sum' }, { type: 'never-imports', module: 'math' }, { type: 'never-imports', module: 'os' }, { type: 'never-imports', module: 're' },
      { type: 'prints-variable' },
    ])).toEqual([true, true, false, false, true, false, false, true, false, false, true, true]);
    expect(await verdicts('print(30)\nprint(len("abc"))\n', [{ type: 'prints-variable' }])).toEqual([false]);
    expect(await verdicts('s = sum\nprint(s([1]))\n', [{ type: 'never-calls', name: 'sum' }])).toEqual([false]);          // taken under another name
    expect(await verdicts('def sum(a):\n    return a\nprint(sum(1))\n', [{ type: 'never-calls', name: 'sum' }])).toEqual([true]);   // the learner's own
  });

  test('[LABCODE-UNIT-003] a failed rule says what is missing; code that does not parse fails', async () => {
    const r = await runPythonChecks('print(1)', [out, check({ type: 'uses', construct: 'for' })]);
    expect(r.status === 'ok' && r.results.map((x) => [x.pass, x.actual])).toEqual([[true, '1\n'], [false, 'Your code does not use a for loop']]);
    const bad = await runPythonChecks('for x in', [check({ type: 'uses', construct: 'for' })]);
    expect(bad.status === 'ok' && bad.results[0].pass).toBe(false);
    expect(bad.status === 'ok' && bad.results[0].actual).toContain('SyntaxError');
  });

  test('[LABCODE-UNIT-004] a failed rule blocks the points; passed and total still count every test', () => {
    const checks = [{ kind: 'stdout' }, { kind: 'code' }];
    expect(scoreChecks(checks, [{ pass: true }, { pass: false }], 10)).toEqual({ passed: 1, total: 2, score: 0, allPassed: false });
    expect(scoreChecks(checks, [{ pass: false }, { pass: true }], 10).score).toBe(5);
    expect(scoreChecks(checks, [{ pass: true }, { pass: true }], 10)).toMatchObject({ score: 10, allPassed: true });
  });

  test('[LABCODE-UNIT-005] the validator: bad rules, hidden rules and rules alone are refused', () => {
    expect(codeRule({ type: 'uses', construct: 'for' }).ok).toBe(true);
    expect(codeRule({ type: 'prints-variable' }).ok).toBe(true);
    for (const bad of [{ type: 'uses', construct: 'goto' }, { type: 'calls', name: 'a.b' }, { type: 'defines-function', name: 'f', params: 11 }, { type: 'x' }, { type: 'calls' }]) {
      expect(codeRule(bad).ok, JSON.stringify(bad)).toBe(false);
    }
    const rule = check({ type: 'uses', construct: 'for' });
    expect(challengeProblems('python', { checks: [out, rule] })).toEqual({});
    expect(challengeProblems('python', { checks: [out, { ...rule, visibility: 'hidden' }] }).checks).toContain('must be a sample');
    expect(challengeProblems('python', { checks: [rule] }).checks).toContain('beside the code rules');
    expect(challengeProblems('git', { checks: [rule] }).checks).toContain('cannot use');
  });

  test('[LABCODE-UNIT-006] words, the learner result and the editor form', () => {
    expect(describeCodeRule({ type: 'defines-function', name: 'add', params: 2 })).toBe('Define a function add with 2 parameters');
    expect(codeRuleFailure({ type: 'never-calls', name: 'sum' })).toContain('does not allow');
    expect(learnerResult(check({ type: 'uses', construct: 'for' }), { pass: false, actual: 'x' })).toEqual({ id: 'r1', name: 'Rule', visibility: 'sample', pass: false, note: 'x' });
    expect(JSON.parse(codeRuleFormToJson(codeRuleToForm('')))).toEqual({ type: 'uses', construct: 'for' });
    const json = '{"type":"defines-function","name":"add","params":2}';
    expect(JSON.parse(codeRuleFormToJson(codeRuleToForm(json)))).toEqual(JSON.parse(json));
  });
});
