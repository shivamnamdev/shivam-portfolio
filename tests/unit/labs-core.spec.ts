import { test, expect } from '@playwright/test';
import { compareOutput, commandWords, evalFsRule, evalGitRule, evalUsedCommand, lookup, scoreResults } from '../../lib/labs/evaluate';
import { CHALLENGE_DEFAULTS, challengeProblems, challengeShape, fsRule, gitRule, trackCreateShape, trackShape } from '../../lib/labs/schema';
import { learnerChallenge, learnerResult } from '../../lib/labs/learnerView';
import { MARKER, buildPythonGrader, parsePythonReport } from '../../lib/labs/pythonGrader';
import { runPythonChecks } from '../../lib/labs/runPython';
import { discardDoc, editDraft, hasUnpublishedChanges, newChallengeDoc, openConflict, publishDoc, stable } from '../../lib/adminApi/labs';
import { parseObject } from '../../lib/adminApi/validate';
import { ApiError } from '../../lib/adminApi/envelope';
import { roleCan } from '../../lib/adminApi/permissions';
import type { ChallengeBody, Check, FsNode, GitRepoState, PythonCheck } from '../../lib/labs/types';

// Open Labs slice L1 (SCP-142): validators, judges, learner view, grader builder, document rules. No database; the runPython cases use the real sandbox.
const refusal = (fn: () => unknown): ApiError => { try { fn(); } catch (e) { return e as ApiError; } throw new Error('expected a refusal'); };

const sample = (extra: Partial<PythonCheck> = {}): PythonCheck => ({ id: 's1', name: 'Sample 1', visibility: 'sample', kind: 'stdout', stdin: '2\n3', expected: '5', compare: 'trim', ...extra }) as PythonCheck;
const hidden = (extra: Partial<PythonCheck> = {}): PythonCheck => ({ id: 'h1', name: 'Test 2', visibility: 'hidden', kind: 'stdout', stdin: '40\n2', expected: 'SECRET-EXPECTED-42', compare: 'trim', ...extra }) as PythonCheck;
const SOLUTION = 'a = int(input())\nb = int(input())\nprint(a + b)\n';
const body = (extra: Partial<ChallengeBody> = {}): ChallengeBody => ({
  title: 'Add two numbers', difficulty: 'easy', tags: ['math'], points: 10, order: 0, open: false, statementMd: 'Read two numbers and print their sum.',
  starter: { code: '# your code' }, checks: [sample(), hidden()], hints: ['HINT-ONE-TEXT'], solution: { code: SOLUTION + '# SOLUTION-CANARY' }, ...extra,
});
const parsePy = (input: unknown, partial = false) => parseObject(input, challengeShape('python', partial));

test.describe('Open labs L1 @unit @regression', () => {
  test('[LAB-UNIT-001] output comparison: exact keeps spaces, trim ignores line-end spaces and blank ends, ignore-case ignores case; CRLF is the same as LF', () => {
    expect(compareOutput('5\n', '5', 'trim')).toBe(true);
    expect(compareOutput('a  \nb\n\n', 'a\nb', 'trim')).toBe(true);
    expect(compareOutput('a \n', 'a', 'exact')).toBe(false);
    expect(compareOutput('a\r\nb', 'a\nb', 'exact')).toBe(true);
    expect(compareOutput('HELLO', 'hello', 'trim')).toBe(false);
    expect(compareOutput(' HeLLo ', 'hello', 'ignore-case')).toBe(true);
    expect(compareOutput('', '5', 'trim')).toBe(false);
  });

  const tree: FsNode = { dir: { home: { dir: { user: { dir: { 'notes.txt': { file: 'hello world\n', mode: '600' }, docs: { dir: {} } } } } } } };
  test('[LAB-UNIT-002] file tree rules: exists, absent, folder, content, mode (defaults 755 folder, 644 file); paths with .. stay inside the tree', () => {
    const t = (rule: Parameters<typeof evalFsRule>[1]) => evalFsRule(tree, rule).pass;
    expect(t({ type: 'exists', path: '/home/user/notes.txt' })).toBe(true);
    expect(t({ type: 'exists', path: '/home/user/missing.txt' })).toBe(false);
    expect(t({ type: 'absent', path: '/home/user/missing.txt' })).toBe(true);
    expect(t({ type: 'absent', path: '/home/user/notes.txt' })).toBe(false);
    expect(t({ type: 'is-dir', path: '/home/user/docs' })).toBe(true);
    expect(t({ type: 'is-dir', path: '/home/user/notes.txt' })).toBe(false);
    expect(t({ type: 'file-equals', path: '/home/user/notes.txt', text: 'hello world' })).toBe(true);
    expect(t({ type: 'file-equals', path: '/home/user/notes.txt', text: 'hello' })).toBe(false);
    expect(t({ type: 'file-contains', path: '/home/user/notes.txt', text: 'world' })).toBe(true);
    expect(t({ type: 'file-contains', path: '/home/user/docs', text: 'x' })).toBe(false);
    expect(t({ type: 'mode', path: '/home/user/notes.txt', mode: '600' })).toBe(true);
    expect(t({ type: 'mode', path: '/home/user/docs', mode: '755' })).toBe(true);
    expect(t({ type: 'mode', path: '/home/user/notes.txt', mode: '644' })).toBe(false);
    expect(t({ type: 'exists', path: '/home/user/docs/../notes.txt' })).toBe(true);
    expect(t({ type: 'exists', path: '/../../home/user/notes.txt' })).toBe(true);   // .. at the root stays at the root
    expect(t({ type: 'exists', path: 'home/user/notes.txt' })).toBe(false);          // relative paths are not accepted
    expect(lookup(tree, '/__proto__')).toBeNull();
    expect(lookup(tree, '/home/constructor')).toBeNull();
  });

  const repo: GitRepoState = {
    commits: [{ id: 'c1', message: 'Initial commit', parents: [] }, { id: 'c2', message: 'Add feature', parents: ['c1'] }, { id: 'c3', message: 'Fix typo', parents: ['c2'] }, { id: 'c4', message: 'Side work', parents: ['c1'] }],
    branches: { main: 'c3', side: 'c4', old: 'c2' }, head: { branch: 'main' }, files: { 'a.txt': 'one\n' },
  };
  test('[LAB-UNIT-003] repository rules: branches, head, commit count, files, last message, merged', () => {
    const t = (rule: Parameters<typeof evalGitRule>[1]) => evalGitRule(repo, rule).pass;
    expect(t({ type: 'branch-exists', name: 'side' })).toBe(true);
    expect(t({ type: 'branch-exists', name: 'nope' })).toBe(false);
    expect(t({ type: 'branch-exists', name: 'constructor' })).toBe(false);
    expect(t({ type: 'branch-absent', name: 'nope' })).toBe(true);
    expect(t({ type: 'branch-absent', name: 'side' })).toBe(false);
    expect(t({ type: 'head-on', branch: 'main' })).toBe(true);
    expect(t({ type: 'head-on', branch: 'side' })).toBe(false);
    expect(evalGitRule({ ...repo, head: { detached: 'c2' } }, { type: 'head-on', branch: 'main' }).pass).toBe(false);
    expect(t({ type: 'commit-count', branch: 'main', min: 3, max: 3 })).toBe(true);
    expect(t({ type: 'commit-count', branch: 'main', min: 4 })).toBe(false);
    expect(t({ type: 'commit-count', branch: 'side', max: 2 })).toBe(true);
    expect(t({ type: 'commit-count', branch: 'nope', min: 1 })).toBe(false);
    expect(t({ type: 'file-equals', path: 'a.txt', text: 'one' })).toBe(true);
    expect(t({ type: 'file-equals', path: 'b.txt', text: 'one' })).toBe(false);
    expect(t({ type: 'file-contains', path: 'a.txt', text: 'on' })).toBe(true);
    expect(t({ type: 'last-commit-message-contains', branch: 'main', text: 'FIX' })).toBe(true);
    expect(t({ type: 'last-commit-message-contains', branch: 'main', text: 'initial' })).toBe(false);
    expect(t({ type: 'merged', branch: 'old', into: 'main' })).toBe(true);       // c2 is an ancestor of c3
    expect(t({ type: 'merged', branch: 'side', into: 'main' })).toBe(false);     // c4 is not
    expect(t({ type: 'merged', branch: 'nope', into: 'main' })).toBe(false);
  });

  test('[LAB-UNIT-004] commands used: the first word of each command, also after a pipe, semicolon or &&', () => {
    expect(commandWords(['ls -la | grep x', 'cd /tmp && mkdir a; touch b', '  git status  '])).toEqual(['ls', 'grep', 'cd', 'mkdir', 'touch', 'git']);
    expect(evalUsedCommand(['cat a | sort'], { command: 'sort', mustUse: true }).pass).toBe(true);
    expect(evalUsedCommand(['cat a'], { command: 'sort', mustUse: true }).pass).toBe(false);
    expect(evalUsedCommand(['rm -rf x'], { command: 'rm', mustUse: false }).pass).toBe(false);
    expect(evalUsedCommand([], { command: 'rm', mustUse: false }).pass).toBe(true);
    expect(evalUsedCommand(['echo rm'], { command: 'rm', mustUse: false }).pass).toBe(true);   // an argument is not a command
  });

  test('[LAB-UNIT-005] scoring: points follow the share of checks passed; no checks scores 0 and is never "all passed"', () => {
    expect(scoreResults([{ pass: true }, { pass: true }, { pass: false }, { pass: false }], 10)).toEqual({ passed: 2, total: 4, score: 5, allPassed: false });
    expect(scoreResults([{ pass: true }, { pass: true }], 10)).toMatchObject({ score: 10, allPassed: true });
    expect(scoreResults([{ pass: true }, { pass: false }, { pass: false }], 10).score).toBe(3);   // rounds down
    expect(scoreResults([], 10)).toEqual({ passed: 0, total: 0, score: 0, allPassed: false });
  });

  test('[LAB-UNIT-006] a valid python challenge parses; tags, points, order, open and hints have defaults the route fills in', () => {
    expect(parsePy(body())).toMatchObject({ title: 'Add two numbers', points: 10, open: false });
    expect(CHALLENGE_DEFAULTS).toEqual({ tags: [], points: 10, order: 0, open: false, hints: [] });
  });

  test('[LAB-UNIT-007] a python challenge is refused for: no checks, unknown field, bad difficulty, points 0 or too many, long statement, NUL, bad tag, 6 hints, empty solution', () => {
    const bad = (extra: Record<string, unknown>) => refusal(() => parsePy({ ...body(), ...extra })).fields ?? {};
    expect(bad({ checks: [] })).toHaveProperty('checks');
    expect(bad({ html: '<b>' })).toHaveProperty('html');
    expect(bad({ difficulty: 'impossible' })).toHaveProperty('difficulty');
    expect(bad({ points: 0 })).toHaveProperty('points');
    expect(bad({ points: 1001 })).toHaveProperty('points');
    expect(bad({ statementMd: 'x'.repeat(20_001) })).toHaveProperty('statementMd');
    expect(bad({ statementMd: 'a\u0000b' })).toHaveProperty('statementMd');
    expect(bad({ statementMd: '' })).toHaveProperty('statementMd');
    expect(bad({ tags: ['Has Capital'] })).toHaveProperty('tags');
    expect(bad({ tags: Array(9).fill('x') })).toHaveProperty('tags');
    expect(bad({ hints: Array(6).fill('h') })).toHaveProperty('hints');
    expect(bad({ solution: { code: '' } })).toHaveProperty('solution');
    expect(bad({ title: 'two\nlines' })).toHaveProperty('title');
    expect(bad({ starter: { code: 5 } })).toHaveProperty('starter');
    expect(bad({ starter: { code: 'x', extra: 1 } })).toHaveProperty('starter');
    expect(bad({ checks: Array(31).fill(0).map((_, i) => sample({ id: `c${i}` })) })).toHaveProperty('checks');
    expect(bad({ checks: [{ id: 'x', name: 'n', visibility: 'sample', kind: 'shell', command: 'ls' }] })).toHaveProperty('checks');
    expect(bad({ checks: [{ ...sample(), compare: 'fuzzy' }] })).toHaveProperty('checks');
  });

  test('[LAB-UNIT-008] cross-field rules: a sample check is required, ids are unique, each kind accepts only its own check kinds', () => {
    expect(challengeProblems('python', { checks: [hidden()] })).toHaveProperty('checks');
    expect(challengeProblems('python', { checks: [sample(), sample()] }).checks).toContain('used twice');
    expect(challengeProblems('python', { checks: [sample(), hidden({ id: 'h2' })] })).toEqual({});
    const git: Check = { id: 'g', name: 'On main', visibility: 'sample', kind: 'git-state', rule: { type: 'head-on', branch: 'main' } };
    expect(challengeProblems('python', { checks: [sample(), git] }).checks).toContain('cannot use');
    expect(challengeProblems('git', { checks: [git] })).toEqual({});
    expect(challengeProblems('linux', { checks: [git] }).checks).toContain('cannot use');
    expect(challengeProblems('linux', { checks: [{ id: 'u', name: 'Uses ls', visibility: 'sample', kind: 'used-command', command: 'ls', mustUse: true }] })).toEqual({});
  });

  test('[LAB-UNIT-009] partial updates accept any subset of fields but never an unknown one or a wrong value', () => {
    expect(parsePy({ title: 'New title' }, true)).toMatchObject({ title: 'New title' });
    expect(parsePy({}, true)).toBeDefined();
    expect(refusal(() => parsePy({ points: 'ten' }, true)).fields).toHaveProperty('points');
    expect(refusal(() => parsePy({ kind: 'git' }, true)).fields).toHaveProperty('kind');
    expect(refusal(() => parsePy({ trackSlug: 'x' }, true)).fields).toHaveProperty('trackSlug');
  });

  const goodRepo = { commits: [{ id: 'c1', message: 'init', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: { 'a.txt': 'x' } };
  const parseGit = (starter: unknown) => parseObject({ ...body(), starter, solution: { commands: ['git status'] }, checks: [{ id: 'g', name: 'n', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'main' } }] }, challengeShape('git'));
  test('[LAB-UNIT-010] a git starter must be a consistent repository: known parents, branches on real commits, head on a real branch', () => {
    expect(parseGit({ repo: goodRepo })).toBeDefined();
    const f = (repo: unknown) => refusal(() => parseGit({ repo })).fields?.starter ?? '';
    expect(f({ ...goodRepo, commits: [{ id: 'c1', message: 'm', parents: ['zz'] }] })).toContain('unknown parent');
    expect(f({ ...goodRepo, branches: { main: 'zz' } })).toContain('unknown commit');
    expect(f({ ...goodRepo, head: { branch: 'dev' } })).toContain('does not exist');
    expect(f({ ...goodRepo, head: { detached: 'zz' } })).toContain('unknown commit');
    expect(f({ ...goodRepo, head: { branch: 'main', detached: 'c1' } })).toContain('{ branch }');
    expect(f({ ...goodRepo, commits: [{ id: 'c1', message: 'a', parents: [] }, { id: 'c1', message: 'b', parents: [] }] })).toContain('unique');
    expect(f({ ...goodRepo, commits: [{ id: 'C 1', message: 'a', parents: [] }] })).not.toBe('');
    expect(f({ ...goodRepo, files: { 'a\u0000': 'x' } })).not.toBe('');
    expect(f({ ...goodRepo, extra: 1 })).not.toBe('');
  });

  const parseLinux = (starter: unknown) => parseObject({ ...body(), starter, solution: { commands: ['ls'] }, checks: [{ id: 'f', name: 'n', visibility: 'sample', kind: 'fs-state', rule: { type: 'exists', path: '/a' } }] }, challengeShape('linux'));
  test('[LAB-UNIT-011] a linux starter must be a sane file tree: names, modes, depth and size are bounded', () => {
    expect(parseLinux({ tree: tree, cwd: '/home/user' })).toBeDefined();
    const f = (t: unknown) => refusal(() => parseLinux({ tree: t, cwd: '/' })).fields?.starter ?? '';
    expect(f({ dir: { 'a/b': { file: 'x' } } })).toContain('invalid name');
    expect(f({ dir: { '..': { file: 'x' } } })).toContain('invalid name');
    expect(f({ dir: { a: { file: 'x', mode: '999' } } })).toContain('mode');
    expect(f({ dir: { a: { file: 'x', dir: {} } } })).toContain('folder (dir) or a file');
    expect(f({ dir: { a: { file: 5 } } })).not.toBe('');
    expect(f({ file: 'x' })).toContain('top of the tree');
    let deep: FsNode = { file: 'x' };
    for (let i = 0; i < 12; i++) deep = { dir: { d: deep } };
    expect(f(deep)).toContain('nested deeper');
    const wide: Record<string, FsNode> = {};
    for (let i = 0; i < 501; i++) wide[`f${i}`] = { file: '' };
    expect(f({ dir: wide })).toContain('more than');
  });

  test('[LAB-UNIT-012] rules: an unknown rule type or an extra field is refused, a good rule parses', () => {
    expect(gitRule({ type: 'merged', branch: 'a', into: 'main' }).ok).toBe(true);
    expect(gitRule({ type: 'rm-rf', name: 'x' }).ok).toBe(false);
    expect(gitRule({ type: 'branch-exists', name: 'x', extra: 1 }).ok).toBe(false);
    expect(gitRule({ type: 'branch-exists', name: '-bad' }).ok).toBe(false);
    expect(fsRule({ type: 'mode', path: '/a', mode: '600' }).ok).toBe(true);
    expect(fsRule({ type: 'mode', path: '/a', mode: 'rwx' }).ok).toBe(false);
    expect(fsRule({ type: 'file-contains', path: '/a', text: '' }).ok).toBe(false);
    expect(fsRule('exists').ok).toBe(false);
    expect(fsRule(null).ok).toBe(false);
  });

  test('[LAB-UNIT-013] tracks: slug, kind and title are required; the kind is fixed at creation; the course link is optional', () => {
    expect(parseObject({ slug: 'python-basics', kind: 'python', title: 'Python basics', description: 'Start here' }, trackCreateShape)).toMatchObject({ kind: 'python' });
    expect(refusal(() => parseObject({ slug: 'x', kind: 'sql', title: 't' }, trackCreateShape)).fields).toHaveProperty('kind');
    expect(refusal(() => parseObject({ slug: 'Bad Slug', kind: 'git', title: 't' }, trackCreateShape)).fields).toHaveProperty('slug');
    expect(refusal(() => parseObject({ kind: 'git', slug: 'x' }, trackCreateShape)).fields).toHaveProperty('title');
    expect(parseObject({ title: 'New' }, trackShape(true))).toMatchObject({ title: 'New' });
    expect(refusal(() => parseObject({ kind: 'git' }, trackShape(true))).fields).toHaveProperty('kind');
  });

  test('[LAB-UNIT-014] LEARNER VIEW: hidden expected values, hint text and the solution never leave the server; samples and test names do', () => {
    const view = learnerChallenge('add', 'python-basics', 'python', body());
    const text = JSON.stringify(view);
    for (const secret of ['SECRET-EXPECTED-42', 'HINT-ONE-TEXT', 'SOLUTION-CANARY', '"solution"', '"hints"']) expect(text, secret).not.toContain(secret);
    expect(view.tests).toEqual([{ id: 's1', name: 'Sample 1', visibility: 'sample' }, { id: 'h1', name: 'Test 2', visibility: 'hidden' }]);
    expect(view.samples).toHaveLength(1);
    expect(view.samples[0]).toMatchObject({ id: 's1', expected: '5' });
    expect(view.hintCount).toBe(1);
    expect(view.hasSolution).toBe(true);
    expect(text).toContain('Read two numbers');
  });

  test('[LAB-UNIT-015] LEARNER RESULT: a hidden test shows only its name and pass or fail; a sample test shows expected and actual', () => {
    const h = learnerResult(hidden(), { pass: false, actual: 'LEAKED-ACTUAL' });
    expect(h).toEqual({ id: 'h1', name: 'Test 2', visibility: 'hidden', pass: false });
    expect(JSON.stringify(h)).not.toContain('SECRET-EXPECTED-42');
    expect(learnerResult(sample(), { pass: false, actual: '6' })).toEqual({ id: 's1', name: 'Sample 1', visibility: 'sample', pass: false, expected: '5', actual: '6' });
    const git: Check = { id: 'g', name: 'On main', visibility: 'sample', kind: 'git-state', rule: { type: 'head-on', branch: 'main' } };
    expect(learnerResult(git, { pass: true })).toEqual({ id: 'g', name: 'On main', visibility: 'sample', pass: true });
  });

  test('[LAB-UNIT-016] the grader script carries check data as base64, so author text can never become code in it', () => {
    const evil = hidden({ expected: '"""\nimport os; os.system("x")\n"""\n\' ${nonce} \\', stdin: '\\"; raise SystemExit; "' });
    const script = buildPythonGrader([sample(), evil], 'nonce-12345678');
    expect(script).not.toContain('os.system');
    expect(script).not.toContain('raise SystemExit');
    expect(script).toContain('nonce-12345678');
    for (const bad of ['', 'short', 'has space 12345', 'quote"quote12345', 'x'.repeat(65), 'new\nline12345']) expect(() => buildPythonGrader([sample()], bad), bad).toThrow();
  });

  test('[LAB-UNIT-017] reading the report: the LAST line with the right nonce wins; another nonce, bad base64 or a wrong shape gives null', () => {
    const line = (nonce: string, data: unknown) => `${MARKER}${nonce}:${Buffer.from(JSON.stringify(data)).toString('base64')}`;
    const good = [{ id: 's1', pass: true, actual: '5' }];
    expect(parsePythonReport(`noise\n${line('n-1234567', good)}\n`, 'n-1234567')).toEqual(good);
    expect(parsePythonReport(`${line('n-1234567', [{ id: 's1', pass: true }])}\n${line('n-1234567', [{ id: 's1', pass: false }])}`, 'n-1234567')).toEqual([{ id: 's1', pass: false }]);
    expect(parsePythonReport(line('other-nonce', good), 'n-1234567')).toBeNull();
    expect(parsePythonReport(`${MARKER}n-1234567:%%%not-base64`, 'n-1234567')).toBeNull();
    expect(parsePythonReport(line('n-1234567', { id: 's1' }), 'n-1234567')).toBeNull();
    expect(parsePythonReport(line('n-1234567', [{ id: 5, pass: true }]), 'n-1234567')).toBeNull();
    expect(parsePythonReport(line('n-1234567', [{ id: 's1', pass: 'yes' }]), 'n-1234567')).toBeNull();
    expect(parsePythonReport('', 'n-1234567')).toBeNull();
  });

  test('[LAB-UNIT-018] documents: draft edits do not touch the published copy; publish copies the draft; discard goes back; unpublished changes are detected by content, not key order', () => {
    const doc = newChallengeDoc('python-basics', 'python', body());
    expect(doc).toMatchObject({ title: 'Add two numbers', published: null, publishedAt: null });
    expect(hasUnpublishedChanges(doc)).toBe(true);
    const live = publishDoc(doc, new Date('2026-12-07T10:00:00.000Z'));
    expect(live.published).toEqual(live.draft);
    expect(live.publishedAt).toBe('2026-12-07T10:00:00.000Z');
    expect(hasUnpublishedChanges(live)).toBe(false);
    const edited = editDraft(live, { title: 'Sum', points: 20, hints: undefined });
    expect(edited.title).toBe('Sum');
    expect(edited.draft).toMatchObject({ title: 'Sum', points: 20, hints: ['HINT-ONE-TEXT'] });
    expect(edited.published?.title).toBe('Add two numbers');
    expect(hasUnpublishedChanges(edited)).toBe(true);
    const back = discardDoc(edited);
    expect(back.draft.title).toBe('Add two numbers');
    expect(back.title).toBe('Add two numbers');
    expect(hasUnpublishedChanges(back)).toBe(false);
    const reordered = { ...live, draft: Object.fromEntries(Object.entries(live.draft).reverse()) as unknown as ChallengeBody };
    expect(hasUnpublishedChanges(reordered)).toBe(false);
    expect(stable({ b: 1, a: [2, { d: 1, c: undefined }] })).toBe('{"a":[2,{"d":1}],"b":1}');
  });

  test('[LAB-UNIT-019] discard refuses when nothing was published or nothing changed', () => {
    expect(refusal(() => discardDoc(newChallengeDoc('t', 'python', body()))).status).toBe(422);
    const live = publishDoc(newChallengeDoc('t', 'python', body()), new Date());
    expect(refusal(() => discardDoc(live)).status).toBe(422);
  });

  test('[LAB-UNIT-020] one open challenge per track: a second published open one is refused, the same one is not, a closed one never is', () => {
    const open = body({ open: true });
    const others = [{ slug: 'a', published: open }, { slug: 'b', published: body() }, { slug: 'c', published: null }];
    expect(openConflict(others, 'z', open)).toContain('"a"');
    expect(openConflict(others, 'a', open)).toBeNull();
    expect(openConflict(others, 'z', body())).toBeNull();
    expect(openConflict([{ slug: 'a', published: null }], 'z', open)).toBeNull();    // an open DRAFT does not block
    expect(openConflict([], 'z', open)).toBeNull();
  });

  test('[LAB-UNIT-021] permissions: owner and admin keys write labs; staff keys only read them', () => {
    expect(roleCan('owner', 'labs:write')).toBe(true);
    expect(roleCan('key-admin', 'labs:write')).toBe(true);
    expect(roleCan('key-staff', 'labs:read')).toBe(true);
    expect(roleCan('key-staff', 'labs:write')).toBe(false);
  });
});

// The real sandbox (Pyodide in a worker thread): a few seconds each. No database, no network.
test.describe('Open labs L1 python runner (real sandbox) @unit @regression', () => {
  test.setTimeout(120_000);
  const run = async (code: string, checks: PythonCheck[]) => {
    const r = await runPythonChecks(code, checks);
    if (r.status !== 'ok') throw new Error(`run ended with ${r.status}`);
    return Object.fromEntries(r.results.map((x) => [x.id, x]));
  };
  const SUM = 'a = int(input())\nb = int(input())\nprint(a + b)\n';

  test('[LAB-UNIT-030] a correct solution passes every stdout check, each run with its own stdin', async () => {
    const r = await run(SUM, [sample(), sample({ id: 's2', stdin: '40\n2', expected: '42' }), sample({ id: 's3', stdin: '0\n0', expected: '0' })]);
    expect(r.s1.pass).toBe(true); expect(r.s2.pass).toBe(true); expect(r.s3.pass).toBe(true);
    expect(r.s2.actual?.trim()).toBe('42');
  });

  test('[LAB-UNIT-031] a wrong answer fails, shows what came out, and a crash or missing input fails without breaking the other checks', async () => {
    const r = await run('a = int(input())\nb = int(input())\nprint(a - b)\n', [sample(), sample({ id: 's2', stdin: '1', expected: '1' }), sample({ id: 's3', stdin: 'x\ny', expected: '0' })]);
    expect(r.s1.pass).toBe(false);
    expect(r.s1.actual?.trim()).toBe('-1');
    expect(r.s2.pass).toBe(false);                 // second input() hits end of input
    expect(r.s3.pass).toBe(false);                 // int('x') raises
    expect(r.s3.actual).toContain('ValueError');
  });

  test('[LAB-UNIT-032] call checks run a function from the learner code, with optional setup, and compare its value', async () => {
    const code = 'def add(a, b):\n    return a + b\n\nitems = [1, 2]\n';
    const r = await run(code, [
      { id: 'c1', name: 'add', visibility: 'sample', kind: 'call', call: 'add(3, 4)', expected: '7' },
      { id: 'c2', name: 'add wrong', visibility: 'hidden', kind: 'call', call: 'add(3, 4)', expected: '8' },
      { id: 'c3', name: 'list', visibility: 'sample', kind: 'call', call: 'sorted(items + extra)', expected: '[1, 2, 3]', setup: 'extra = [3]' },
      { id: 'c4', name: 'text', visibility: 'sample', kind: 'call', call: "'ab'", expected: "ab" },
      { id: 'c5', name: 'missing', visibility: 'sample', kind: 'call', call: 'nope(1)', expected: '1' },
    ]);
    expect(r.c1.pass).toBe(true); expect(r.c2.pass).toBe(false); expect(r.c3.pass).toBe(true); expect(r.c4.pass).toBe(true);
    expect(r.c5.pass).toBe(false); expect(r.c5.actual).toContain('NameError');
  });

  test('[LAB-UNIT-033] a learner program that prints a fake result line, exits early or never ends cannot pass: forged lines are ignored, sys.exit fails, a loop times out', async () => {
    const forged = `print("${MARKER}whatever:W3siaWQiOiJzMSIsInBhc3MiOnRydWV9XQ==")\nraise SystemExit(0)\n`;
    const r = await run(forged, [sample()]);
    expect(r.s1.pass).toBe(false);
    const loop = await runPythonChecks('while True:\n    pass\n', [sample()]);
    expect(loop.status).toBe('timeout');
  });

  test('[LAB-UNIT-034] the prompt of input() is part of the output (like a real terminal) and the typed answer is not echoed', async () => {
    const r = await run('n = input("Number: ")\nprint(n)\n', [sample({ id: 'p', stdin: '7', expected: 'Number: 7' }), sample({ id: 'q', stdin: '7', expected: '7' })]);
    expect(r.p.pass).toBe(true);
    expect(r.q.pass).toBe(false);
  });
});
