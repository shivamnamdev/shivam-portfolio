import { test, expect } from '@playwright/test';
import {
  FS_RULE_TYPES, GIT_RULE_TYPES, NEW_LINUX_START, NEW_PROJECT_REPO, fsRuleFormToJson, fsRuleToForm, gitRuleFormToJson, gitRuleToForm, parseLinuxStart, parseRepoJson, challengeChanges, challengeProblems, challengeToForm, emptyCheckRow, emptyTrackForm, formToBody, nextCheckId, splitTags, starterTemplate, trackBody, trackProblems,
  type ChallengeForm, type TrackView,
} from '../../lib/adminUi/labs';
import { challengeProblems as serverProblems, challengeShape, fsRule, gitRule, trackCreateShape } from '../../lib/labs/schema';
import { gradeCommandLab, gradeGit, gradeLinux } from '../../lib/labs/gradeCommands';
import { isCommandKind, promptFor, replayCommands, runCommand, startCommandLab } from '../../lib/labs/commandLab';
import { parseObject } from '../../lib/adminApi/validate';
import { sameJson } from '../../lib/adminUi/forms';
import { NAV } from '../../lib/adminUi/nav';
import { runPythonChecks } from '../../lib/labs/runPython';
import type { CommandSolution, GitStarter, LabKind, LinuxStarter, PythonCheck, PythonSolution } from '../../lib/labs/types';

// Open Labs slice L2 (SCP-142): the pure helpers behind the Labs admin screens. Drift guards run the same input through the server validators,
// so a form the screen calls fine is one the server accepts, and the hints the screen shows match what the server refuses.
const KINDS: LabKind[] = ['python', 'git', 'linux'];
const serverAccepts = (kind: LabKind, body: unknown): boolean => {
  try { const b = parseObject(body, challengeShape(kind)); return Object.keys(serverProblems(kind, b as never)).length === 0; } catch { return false; }
};
const pyForm = (): ChallengeForm => challengeToForm(starterTemplate('python', 'Greet'), 'python');

test.describe('Admin UI labs @unit @regression', () => {
  test('[AUI-LAB-001] the Labs screen is in the sidebar under Content', () => {
    expect(NAV.find((n) => n.href === '/admin/labs')).toMatchObject({ label: 'Labs', group: 'Content', ready: true });
  });

  test('[AUI-LAB-002] every kind\'s new-challenge template is valid for the server, has a sample and a hidden test where possible, and the form shows no problem', () => {
    for (const kind of KINDS) {
      const body = starterTemplate(kind, 'My challenge');
      expect(serverAccepts(kind, body), kind).toBe(true);
      expect(body.checks.some((c) => c.visibility === 'sample'), kind).toBe(true);
      expect(challengeProblems(challengeToForm(body, kind), kind), kind).toEqual([]);
    }
  });

  test('[AUI-LAB-003] form round trip: body -> form -> body gives the same body for every kind (nothing is lost on save)', () => {
    for (const kind of KINDS) {
      const body = { ...starterTemplate(kind, 'Round trip'), tags: ['loops', 'strings'], hints: ['first', 'second'], constraintsMd: '1 <= n <= 10', points: 25, order: 3, open: true,
        solution: kind === 'python' ? { code: 'print(1)\n', explanationMd: 'because' } : { commands: ['ls', 'pwd'], explanationMd: 'because' } };
      const again = formToBody(challengeToForm(body, kind), kind);
      expect(again.ok, kind).toBe(true);
      if (again.ok) expect(sameJson(again.body, body), kind).toBe(true);
    }
    const call = { ...starterTemplate('python', 'Call'), checks: [{ id: 'c1', name: 'add', visibility: 'sample', kind: 'call', call: 'add(1, 2)', expected: '3', setup: 'x = 1' }] } as never;
    const back = formToBody(challengeToForm(call, 'python'), 'python');
    expect(back.ok && sameJson(back.body, call)).toBe(true);
  });

  test('[AUI-LAB-004] a JSON box that does not parse is reported before anything is sent, naming the box', () => {
    const f = challengeToForm(starterTemplate('git', 'x'), 'git');
    const bad = formToBody({ ...f, starterJson: '{ nope' }, 'git');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toContain('starting repository');
    const badRule = formToBody({ ...f, checks: [{ ...f.checks[0], ruleJson: '[' }] }, 'git');
    expect(!badRule.ok && badRule.message).toContain(f.checks[0].name);
  });

  test('[AUI-LAB-005] DRIFT GUARD: each problem the screen reports is also refused by the server', () => {
    const cases: Array<[string, Partial<ChallengeForm>]> = [
      ['empty title', { title: '' }], ['two-line title', { title: 'a\nb' }], ['empty question', { statementMd: '' }], ['points 0', { points: '0' }], ['points 1001', { points: '1001' }],
      ['bad tag', { tags: 'Bad Tag!' }], ['9 tags', { tags: 'a,b,c,d,e,f,g,h,i' }], ['6 hints', { hints: ['1', '2', '3', '4', '5', '6'] }], ['empty solution', { solutionCode: '' }],
      ['no tests', { checks: [] }], ['no sample', { checks: [emptyCheckRow('stdout', 't1', 'hidden')] }], ['duplicate ids', { checks: [emptyCheckRow('stdout', 't1'), emptyCheckRow('stdout', 't1')] }],
      ['git check in python', { checks: [{ ...emptyCheckRow('git-state', 't1'), ruleJson: '{"type":"head-on","branch":"main"}' }] }], ['bad test id', { checks: [emptyCheckRow('stdout', 'Bad Id')] }],
      ['empty call', { checks: [emptyCheckRow('call', 't1')] }], ['time limit 50', { timeLimitMs: '50' }],
    ];
    for (const [name, patch] of cases) {
      const f = { ...pyForm(), ...patch };
      expect(challengeProblems(f, 'python').length, `screen: ${name}`).toBeGreaterThan(0);
      const b = formToBody(f, 'python');
      expect(!b.ok || !serverAccepts('python', b.body), `server: ${name}`).toBe(true);
    }
  });

  test('[AUI-LAB-006] tags are split on commas, trimmed and lower-cased; empty ones are dropped', () => {
    expect(splitTags(' Loops, strings ,, Big O ')).toEqual(['loops', 'strings', 'big o']);
    expect(splitTags('')).toEqual([]);
  });

  test('[AUI-LAB-007] an update sends only what changed', () => {
    const before = starterTemplate('python', 'A');
    expect(challengeChanges(before, { ...before })).toEqual({});
    expect(challengeChanges(before, { ...before, title: 'B', points: 20 })).toEqual({ title: 'B', points: 20 });
    expect(Object.keys(challengeChanges(before, { ...before, checks: [...before.checks].reverse() }))).toEqual(['checks']);
    const reordered = Object.fromEntries(Object.entries(before).reverse()) as typeof before;
    expect(challengeChanges(before, reordered)).toEqual({});
  });

  test('[AUI-LAB-008] new test ids fill the first free t-number', () => {
    expect(nextCheckId([])).toBe('t1');
    expect(nextCheckId([{ id: 't1' }, { id: 't3' }])).toBe('t2');
    expect(nextCheckId([{ id: 't1' }, { id: 't2' }])).toBe('t3');
  });

  test('[AUI-LAB-009] tracks: the screen\'s hints match the server; create sends slug and kind, an update sends only changes', () => {
    const f = { ...emptyTrackForm(), slug: 'python-basics', title: 'Python basics', description: 'Start here' };
    expect(trackProblems(f, true)).toEqual([]);
    expect(parseObject(trackBody(f, true), trackCreateShape)).toMatchObject({ slug: 'python-basics', kind: 'python', order: 0 });
    for (const [name, patch] of [['bad slug', { slug: 'Bad Slug' }], ['no title', { title: '' }], ['bad course', { courseSlug: 'Not A Slug' }], ['bad order', { order: '-1' }]] as const) {
      const bad = { ...f, ...patch };
      expect(trackProblems(bad, true).length, name).toBeGreaterThan(0);
      expect(() => parseObject(trackBody(bad, true), trackCreateShape), name).toThrow();
    }
    const view: TrackView = { slug: 'python-basics', status: 'draft', version: 1, title: 'Python basics', kind: 'python', description: 'Start here', order: 0, updatedAt: '' };
    expect(trackBody({ ...f }, false, view)).toEqual({});
    expect(trackBody({ ...f, title: 'Python 101', order: '2' }, false, view)).toEqual({ title: 'Python 101', order: 2 });
  });

  test('[AUI-LAB-010] the python template\'s own solution passes its tests in the real sandbox, so "Run my solution" is green straight after Create', async () => {
    test.setTimeout(60_000);
    const t = starterTemplate('python', 'Greet');
    const r = await runPythonChecks((t.solution as PythonSolution).code, t.checks as PythonCheck[]);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.results.every((x) => x.pass)).toBe(true);
  });

  test('[AUI-LAB-011] git rule fields: every server rule type has a form, the form round-trips, and filled forms pass the server validator', () => {
    const serverTypes = ['branch-exists', 'branch-absent', 'head-on', 'commit-count', 'file-equals', 'file-contains', 'last-commit-message-contains', 'merged', 'commit-message-contains', 'file-exists'];
    expect(GIT_RULE_TYPES.map((t) => t.type).sort()).toEqual([...serverTypes].sort());
    const filled: Record<string, string> = { name: 'feature', branch: 'main', path: 'notes.txt', text: 'hello', min: '2', max: '3', into: 'main' };
    for (const t of GIT_RULE_TYPES) {
      const form = { ...gitRuleToForm(''), type: t.type, ...filled };
      const json = gitRuleFormToJson(form);
      const rule = JSON.parse(json);
      expect(Object.keys(rule).sort(), t.type).toEqual(['type', ...t.fields].sort());   // only the fields of the type
      expect(gitRule(rule).ok, t.type).toBe(true);
      expect(gitRuleToForm(json), t.type).toMatchObject({ type: t.type, ...Object.fromEntries(t.fields.map((k) => [k, filled[k]])) });
    }
    expect(JSON.parse(gitRuleFormToJson({ ...gitRuleToForm(''), type: 'commit-count', branch: 'main', min: '', max: '4' }))).toEqual({ type: 'commit-count', branch: 'main', max: 4 });
    expect(gitRuleToForm('not json').type).toBe('branch-exists');
    expect(gitRuleToForm('{"type":"unknown"}').type).toBe('branch-exists');
    expect(gitRule(JSON.parse(gitRuleFormToJson(gitRuleToForm('')))).ok).toBe(false);   // an empty name is refused by the server, with its message
  });

  test('[AUI-LAB-012] a new git test with no rule yet is sent with the default rule, not as broken JSON', () => {
    const f = challengeToForm(starterTemplate('git', 'x'), 'git');
    f.checks = [...f.checks, { ...emptyCheckRow('git-state', 't9', 'hidden') }];
    const r = formToBody(f, 'git');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.body.checks.at(-1)).toMatchObject({ kind: 'git-state', rule: { type: 'branch-exists', name: '' } });
  });

  test('[AUI-LAB-013] the starting repository box: a valid repository is read, broken ones are refused', () => {
    expect(parseRepoJson(JSON.stringify(NEW_PROJECT_REPO))).toEqual(NEW_PROJECT_REPO);
    const bad = [
      'nope', '[]', '{}', JSON.stringify({ ...NEW_PROJECT_REPO, branches: { main: 'zz' } }), JSON.stringify({ ...NEW_PROJECT_REPO, head: { branch: 'dev' } }),
      JSON.stringify({ ...NEW_PROJECT_REPO, files: { a: 1 } }), JSON.stringify({ ...NEW_PROJECT_REPO, commits: [{ id: 'c1' }] }), JSON.stringify({ ...NEW_PROJECT_REPO, head: { detached: 'x' } }),
    ];
    for (const b of bad) expect(parseRepoJson(b), b.slice(0, 40)).toBeNull();
    expect(challengeShape('git').starter({ repo: NEW_PROJECT_REPO }).ok).toBe(true);   // the new-project repository passes the server validator
  });

  test('[AUI-LAB-014] the git template\'s own solution passes its tests in the simulator, so "Run my solution" is green straight after Create', () => {
    const t = starterTemplate('git', 'Branch');
    const results = gradeGit((t.starter as GitStarter).repo, t.checks, (t.solution as CommandSolution).commands);
    expect(results.every((r) => r.pass)).toBe(true);
  });

  test('[AUI-LAB-015] file rule fields: every server rule type has a form, the form round-trips, filled forms pass the server validator', () => {
    const fill = { path: '/home/learner/a.txt', text: 'hello', mode: '600' };
    for (const spec of FS_RULE_TYPES) {
      const json = fsRuleFormToJson({ type: spec.type, path: '', text: '', mode: '', ...Object.fromEntries(spec.fields.map((k) => [k, fill[k]])) });
      expect(fsRule(JSON.parse(json)).ok, spec.type).toBe(true);
      expect(fsRuleToForm(json)).toMatchObject({ type: spec.type, ...Object.fromEntries(spec.fields.map((k) => [k, fill[k]])) });
    }
    expect(new Set(FS_RULE_TYPES.map((t) => t.type))).toEqual(new Set(['exists', 'absent', 'is-dir', 'file-equals', 'file-contains', 'mode']));
    expect(fsRuleToForm('not json').type).toBe('exists');
    const f = challengeToForm(starterTemplate('linux', 'x'), 'linux');
    f.checks = [...f.checks, { ...emptyCheckRow('fs-state', 't9', 'hidden') }];
    const r = formToBody(f, 'linux');
    expect(r.ok && r.body.checks.at(-1)).toMatchObject({ kind: 'fs-state', rule: { type: 'exists', path: '' } });   // a new test is sent with the default rule
  });

  test('[AUI-LAB-016] the starting files box: valid files and folder are read, broken ones or a missing folder are refused', () => {
    const json = JSON.stringify(NEW_LINUX_START.tree);
    expect(parseLinuxStart(json, '/home/learner')).toEqual(NEW_LINUX_START);
    expect(parseLinuxStart(json, '')).toEqual({ tree: NEW_LINUX_START.tree, cwd: '/' });
    for (const [t, cwd] of [['nope', '/'], ['[]', '/'], ['{"file":"x"}', '/'], [json, '/home/nobody'], [json, '/home/learner/notes.txt'], [json, 'home']]) {
      expect(parseLinuxStart(t, cwd), `${t.slice(0, 20)} ${cwd}`).toBeNull();
    }
    expect(challengeShape('linux').starter(NEW_LINUX_START).ok).toBe(true);
    expect(serverProblems('linux', { starter: NEW_LINUX_START })).toEqual({});
  });

  test('[AUI-LAB-017] the linux template\'s own solution passes its tests, and both command kinds grade through one entry point', () => {
    const t = starterTemplate('linux', 'Folder');
    const sol = (t.solution as CommandSolution).commands;
    expect(gradeLinux(t.starter as LinuxStarter, t.checks, sol).every((r) => r.pass)).toBe(true);
    expect(gradeCommandLab('linux', t.starter, t.checks, sol)).toEqual(gradeLinux(t.starter as LinuxStarter, t.checks, sol));
    expect(gradeCommandLab('linux', t.starter, t.checks, ['ls']).every((r) => r.pass)).toBe(false);
    const g = starterTemplate('git', 'Branch');
    expect(gradeCommandLab('git', g.starter, g.checks, (g.solution as CommandSolution).commands).every((r) => r.pass)).toBe(true);
    const mixed = gradeLinux(t.starter as LinuxStarter, [{ id: 'x', name: 'x', visibility: 'sample', kind: 'stdout', expected: '', compare: 'trim' }], sol);
    expect(mixed[0]).toMatchObject({ pass: false });                                     // a python test can never pass a linux lab
  });

  test('[AUI-LAB-018] the shared terminal: prompts, replay with clear, and the kind switch', () => {
    expect(isCommandKind('git') && isCommandKind('linux') && !isCommandKind('python')).toBe(true);
    const l = startCommandLab('linux', NEW_LINUX_START);
    expect(promptFor(l)).toBe('learner@labs:~$');
    const r = runCommand(l, 'mkdir p && cd p');
    expect(r.line).toEqual({ cmd: 'mkdir p && cd p', output: '', ok: true, prompt: 'learner@labs:~$' });
    expect(promptFor(r.state)).toBe('learner@labs:~/p$');
    const back = replayCommands('linux', NEW_LINUX_START, ['ls', 'clear', 'mkdir p', 'cd p']);
    expect(back.lines.map((x) => x.cmd)).toEqual(['mkdir p', 'cd p']);                  // clear empties the screen
    expect(back.lines[1].prompt).toBe('learner@labs:~$');
    expect(promptFor(back.state)).toBe('learner@labs:~/p$');
    const g = replayCommands('git', { repo: NEW_PROJECT_REPO }, ['git switch -c feature']);
    expect(g.state.kind).toBe('git');
    expect(g.lines[0]).toMatchObject({ prompt: '$', ok: true });
  });
});
