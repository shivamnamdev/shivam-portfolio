import { test, expect } from '@playwright/test';
import { runPythonChecks } from '../../lib/labs/runPython';
import { challengeProblems, challengeShape } from '../../lib/labs/schema';
import { parseObject } from '../../lib/adminApi/validate';
import { ApiError } from '../../lib/adminApi/envelope';
import { learnerChallenge, learnerResult } from '../../lib/labs/learnerView';
import { fileNameProblem, filesForCheck, filesProblem, starterFiles } from '../../lib/labs/files';
import { challengeProblems as formProblems, challengeToForm, formToBody, rowsToFiles, fileRowProblems } from '../../lib/adminUi/labs';
import type { ChallengeBody, PythonCheck } from '../../lib/labs/types';

// Starting files and file checks for Python labs (docs/architecture/labs-multi-file.md, SCP-152). The run cases use the real sandbox.
const stdout = (id: string, expected: string, extra: Partial<PythonCheck> = {}): PythonCheck => ({ id, name: id, visibility: 'sample', kind: 'stdout', expected, compare: 'trim', ...extra }) as PythonCheck;
const file = (id: string, path: string, expected: string, extra: Partial<PythonCheck> = {}): PythonCheck => ({ id, name: id, visibility: 'sample', kind: 'file', path, expected, compare: 'trim', ...extra }) as PythonCheck;
const passes = async (code: string, checks: PythonCheck[], files?: Record<string, string>) => {
  const r = await runPythonChecks(code, checks, files);
  expect(r.status).toBe('ok');
  return r.status === 'ok' ? r.results.map((x) => x.pass) : [];
};
const refusal = (fn: () => unknown): ApiError => { try { fn(); } catch (e) { return e as ApiError; } throw new Error('expected a refusal'); };
const parsePy = (input: unknown) => parseObject(input, challengeShape('python'));
const body = (extra: Partial<ChallengeBody> = {}): ChallengeBody => ({
  title: 'Count lines', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 'Count the lines of data.txt.',
  starter: { code: '# read data.txt', files: { 'data.txt': 'a\nb\nc\n' } }, checks: [stdout('s1', '3'), stdout('h1', '2', { visibility: 'hidden', files: { 'data.txt': 'HIDDEN-FILE-TEXT\nz\n' } })],
  hints: [], solution: { code: 'print(len(open("data.txt").read().split()))' }, ...extra,
});

test.describe('Labs starting files and file checks (SCP-152) @unit @regression', () => {
  test('[LABFILES-UNIT-010] a starting file is there for every check, for stdout, function and file checks', async () => {
    const code = 'print(open("data.txt").read().strip())\ndef first():\n    return open("data.txt").read().split()[0]\n';
    const call = { id: 'c', name: 'c', visibility: 'sample', kind: 'call', call: 'first()', expected: "'a'" } as PythonCheck;
    expect(await passes(code, [stdout('a', 'a\nb'), stdout('b', 'a\nb'), call], { 'data.txt': 'a\nb\n' })).toEqual([true, true, true]);
    expect(await passes('print(open("data.txt").read().strip())', [stdout('a', 'x')])).toEqual([false]);   // no files given: FileNotFoundError, not a pass
  });

  test('[LABFILES-UNIT-011] a program that overwrites or deletes a starting file does not change what the next check sees', async () => {
    const code = 'import os\nprint(open("data.txt").read().strip())\nopen("data.txt", "w").write("changed")\nos.remove("data.txt")';
    expect(await passes(code, [stdout('a', 'orig'), stdout('b', 'orig'), stdout('c', 'orig')], { 'data.txt': 'orig' })).toEqual([true, true, true]);
  });

  test('[LABFILES-UNIT-012] a check\'s own files replace the lab\'s files of the same name and add the others', async () => {
    const code = 'print(open("data.txt").read().strip(), open("extra.txt").read().strip() if __import__("os").path.exists("extra.txt") else "no-extra")';
    const checks = [stdout('a', 'base no-extra'), stdout('b', 'own own-extra', { files: { 'data.txt': 'own', 'extra.txt': 'own-extra' } }), stdout('c', 'base no-extra')];
    expect(await passes(code, checks, { 'data.txt': 'base' })).toEqual([true, true, true]);
  });

  test('[LABFILES-UNIT-013] a file check reads the file the program wrote: right text, wrong text, no file, a file never closed, pattern compare, stdin', async () => {
    const write = 'name = input()\nf = open("out.txt", "w")\nf.write("Hello " + name + "\\n")';   // never closed: still read
    expect(await passes(write, [file('a', 'out.txt', 'Hello Ann', { stdin: 'Ann' }), file('b', 'out.txt', 'Hello Bob', { stdin: 'Ann' }),
      file('c', 'out.txt', 'Hello {n}', { stdin: 'Zed', compare: 'pattern' }), file('d', 'other.txt', 'x', { stdin: 'Ann' })])).toEqual([true, false, true, false]);
    const r = await runPythonChecks(write, [file('d', 'other.txt', 'x', { stdin: 'Ann' }), file('e', 'out.txt', 'Hello Bob', { stdin: 'Ann' })]);
    if (r.status !== 'ok') throw new Error('run');
    expect(r.results[0].actual).toBe('[other.txt was not created]');
    expect(r.results[1].actual).toBe('Hello Ann\n');                                    // what the file held, so the learner can see the difference
  });

  test('[LABFILES-UNIT-014] a file check sees a starting file the program appended to, and a crash is an error, not a pass', async () => {
    expect(await passes('open("log.txt", "a").write("new\\n")', [file('a', 'log.txt', 'old\nnew')], { 'log.txt': 'old\n' })).toEqual([true]);
    const r = await runPythonChecks('raise ValueError("boom")', [file('a', 'out.txt', 'x')]);
    if (r.status !== 'ok') throw new Error('run');
    expect(r.results[0]).toMatchObject({ pass: false, error: true });
    expect(r.results[0].actual).toContain('ValueError');
  });

  test('[LABFILES-UNIT-015] names: flat, safe, not main.py; sizes and counts are limited', () => {
    for (const ok of ['data.txt', 'a-b_c.csv', 'x', '9.json']) expect(fileNameProblem(ok), ok).toBeNull();
    for (const bad of ['', '.hidden', '../x', 'a/b', '/etc/passwd', 'main.py', 'sp ace.txt', 'a\\b', 'x'.repeat(41)]) expect(fileNameProblem(bad), bad).not.toBeNull();
    const many = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`f${i}.txt`, 'x']));
    expect(filesProblem(many)).toContain('at most 5');
    expect(filesProblem({ 'a.txt': 'x'.repeat(20_001) })).toContain('20000');
    expect(filesProblem({ 'a.txt': 'x'.repeat(20_000), 'b.txt': 'x'.repeat(20_000), 'c.txt': 'x'.repeat(20_000) })).toContain('together');
    expect(filesProblem({ 'a.txt': 'x\u0000' })).toContain('NUL');
    expect(filesProblem(['x'])).not.toBeNull();
    expect(filesProblem({ 'a.txt': 5 })).not.toBeNull();
    expect(filesProblem({})).toBeNull();
    expect(filesForCheck({ 'a.txt': '1', 'b.txt': '2' }, { 'b.txt': 'own' })).toEqual({ 'a.txt': '1', 'b.txt': 'own' });
    expect(starterFiles({ code: 'x' })).toBeUndefined();
    expect(starterFiles({ code: 'x', files: {} })).toBeUndefined();
    expect(starterFiles({ code: 'x', files: { 'a.txt': '1' } })).toEqual({ 'a.txt': '1' });
  });

  test('[LABFILES-UNIT-016] the schema accepts files and file checks, refuses bad ones, and a lab with no files parses as before', () => {
    expect(parsePy(body())).toMatchObject({ starter: { files: { 'data.txt': 'a\nb\nc\n' } } });
    const old = { ...body(), starter: { code: '# x' } };
    expect(parsePy(old)).toBeTruthy();
    const withFileCheck = body({ checks: [stdout('s1', '3'), file('f1', 'out.txt', 'x')] });
    expect(parsePy(withFileCheck)).toBeTruthy();
    expect(refusal(() => parsePy(body({ starter: { code: 'x', files: { 'main.py': 'x' } } }))).fields).toHaveProperty('starter');
    expect(refusal(() => parsePy(body({ checks: [file('f1', '../out.txt', 'x'), stdout('s1', 'x')] }))).fields).toHaveProperty('checks');
    expect(refusal(() => parsePy(body({ checks: [stdout('s1', 'x', { files: { 'a/b.txt': 'x' } })] }))).fields).toHaveProperty('checks');
    expect(challengeProblems('python', body({ checks: [file('f1', 'out.txt', '{bad', { compare: 'pattern' }), stdout('s1', 'x')] }))).toHaveProperty('checks');
    expect(challengeProblems('git', { checks: [file('f1', 'out.txt', 'x')] })).toHaveProperty('checks');   // a file check belongs to Python labs only
  });

  test('[LABFILES-UNIT-017] LEARNER VIEW: starting files and sample tests\' files are sent; a hidden test\'s files and expected text never are', () => {
    const view = learnerChallenge('count', 'python-basics', 'python', body());
    const text = JSON.stringify(view);
    expect(text).toContain('"data.txt"');
    expect(text).not.toContain('HIDDEN-FILE-TEXT');
    const withFile = body({ checks: [file('f1', 'out.txt', 'SECRET-OUT', { visibility: 'hidden' }), file('f2', 'out.txt', 'shown-out')] });
    const t2 = JSON.stringify(learnerChallenge('count', 'python-basics', 'python', withFile));
    expect(t2).not.toContain('SECRET-OUT');
    expect(t2).toContain('shown-out');
    expect(learnerResult(file('f2', 'out.txt', 'shown-out'), { pass: false, actual: 'got' })).toMatchObject({ expected: 'shown-out', actual: 'got' });
    expect(learnerResult(file('f1', 'out.txt', 'SECRET-OUT', { visibility: 'hidden' }), { pass: false, actual: 'got' })).toEqual({ id: 'f1', name: 'f1', visibility: 'hidden', pass: false });
  });

  test('[LABFILES-UNIT-018] the admin form round-trips files, leaves blank rows out and warns about duplicates, bad names and a missing file name', () => {
    const form = challengeToForm(body(), 'python');
    expect(form.starterFiles).toEqual([{ name: 'data.txt', text: 'a\nb\nc\n' }]);
    expect(form.checks[1].files).toEqual([{ name: 'data.txt', text: 'HIDDEN-FILE-TEXT\nz\n' }]);
    const back = formToBody(form, 'python');
    expect(back.ok && back.body.starter).toEqual(body().starter);
    expect(back.ok && back.body.checks[1]).toEqual(body().checks[1]);
    expect(rowsToFiles([{ name: '', text: '' }, { name: ' a.txt ', text: 'x' }])).toEqual({ 'a.txt': 'x' });
    expect(fileRowProblems([{ name: 'a.txt', text: '1' }, { name: 'a.txt', text: '2' }], 'Files')[0]).toContain('same name');
    expect(fileRowProblems([{ name: '../x', text: '1' }], 'Files')).toHaveLength(1);
    expect(fileRowProblems([{ name: 'a.txt', text: '1' }], 'Files')).toEqual([]);
    const noPath = challengeToForm(body({ checks: [stdout('s1', '1'), file('f1', 'out.txt', 'x')] }), 'python');
    expect(formProblems(noPath, 'python')).toEqual([]);
    noPath.checks[1].path = '';
    expect(formProblems(noPath, 'python').join(' ')).toContain('File written');
  });
});
