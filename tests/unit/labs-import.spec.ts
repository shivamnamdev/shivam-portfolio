import { test, expect } from '@playwright/test';
import { WORKSHEET_NOTE, challengeSlugFor, commandsFrom, gitChallenge, gitChecks, importRequestProblem, labSources, pythonChallenge, seedToRepo, slugify, trackDoc, trackSlugFor, type LabSource } from '../../lib/labs/importLabs';
import { replayGit, repoState, runGit, startGit, type GitSim } from '../../lib/labs/gitSim';
import { gradeGit } from '../../lib/labs/gradeCommands';
import { evalGitRule } from '../../lib/labs/evaluate';
import { describeGitRule } from '../../lib/labs/describe';
import { assertChallenge, challengeShape, gitRule } from '../../lib/labs/schema';
import { parseObject } from '../../lib/adminApi/validate';
import { labsReport } from '../../lib/labs/report';
import { isReport } from '../../lib/adminApi/enrolments';
import { practiceTrack, catalogView, isMissingTable, type CatalogTrack } from '../../lib/labs/learner';
import { EMPTY_FOLDER_REPO, GIT_RULE_TYPES, gitRuleFormToJson, gitRuleToForm, IMPORT_LEGEND, importBatches, importProgress, importState, importSummary, mergeImport, parseRepoJson, type ImportResult } from '../../lib/adminUi/labs';
import type { GitRepoState } from '../../lib/labs/types';

// Open Labs slice L6 (docs/architecture/open-labs.md section 18): import of the courses' labs, git init, two new git rules, the Labs report and
// the "Practice this course" link. The git fixtures mirror the real Day 01 and Day 02 files of the Git course (shortened).
const RAW = 'https://raw.githubusercontent.com/o/r/main';
const DAY01_INSTRUCTIONS = [
  '# Day 01: your first repository',
  '1. git init  ← start the repository',
  '2. git status',
  'Create `README.md` with:',
  '```',
  '# My project',
  '```',
  '```bash',
  'git add README.md',
  'git commit -m "Initial commit"',
  'git log --oneline',
  '```',
].join('\n');
const DAY01_EXPECTED = { branch: 'main', minCommits: 1, requiredFiles: ['README.md'], requiredCommitMessageContains: 'initial', requiredCommands: ['git init', 'git add .', 'git commit -m x'] };
const DAY01_VALIDATOR = { steps: [{ command: 'git status', check: 'output_not_empty' }, { check: 'file_staged', value: 'README.md' }, { check: 'commits_min', value: 1 }, { check: 'commit_message_contains', value: 'Initial' }] };

test.describe('Open Labs import, git init, report and practice link (L6) @unit', () => {
  test('[LABI-UNIT-001] slugs: ASCII, lower case, capped; track and challenge slugs carry the course', () => {
    expect(slugify('Day 03: Lists & Tuples!')).toBe('day-03-lists-tuples');
    expect(slugify('Café — naïve')).toBe('cafe-naive');
    expect(slugify('x'.repeat(100), 10)).toBe('xxxxxxxxxx');
    expect(trackSlugFor('python-basics', 'python')).toBe('python-basics-python-practice');
    expect(challengeSlugFor('git-course', 'Day 01: Init')).toBe('git-course-day-01-init');
    expect(challengeSlugFor('c', '!!!')).toBe('c-lab');
  });

  test('[LABI-UNIT-002] labSources: walks every lesson once, numbers them, makes slugs unique and names why one is skipped', () => {
    const map = {
      py: [
        { githubAssignments: {
          a: { title: 'Day 1: Variables', rawUrl: `${RAW}/d1.md`, solutionUrl: `${RAW}/Solution.py` },
          b: { title: 'Day 1: Variables', rawUrl: `${RAW}/d1b.md`, solutionUrl: `${RAW}/Solution2.py`, carryOverCode: true },
        } },
        { githubAssignments: {
          same: { title: 'Day 1: Variables', rawUrl: `${RAW}/d1.md`, solutionUrl: `${RAW}/Solution.py` }, // the same files again: once only
          word: { title: 'Day 2', rawUrl: `${RAW}/d2.docx`, solutionUrl: `${RAW}/s.py` },
          exam: { title: 'Final exam', rawUrl: `${RAW}/e.md`, solutionUrl: `${RAW}/e.py`, isExam: true },
          nosol: { title: 'Day 3', rawUrl: `${RAW}/d3.md` },
          ipynb: { title: 'Day 4', rawUrl: `${RAW}/d4.md`, solutionUrl: `${RAW}/s.ipynb` },
          untitled: { rawUrl: `${RAW}/x.md` },
        } },
      ],
      git: [{ githubAssignments: {
        g1: { title: 'Day 01', labType: 'git', instructionsUrl: `${RAW}/i.md`, starterRepoUrl: `${RAW}/seed.json`, validatorUrl: `${RAW}/v.json` },
        g2: { title: 'Day 02', labType: 'git', instructionsUrl: `${RAW}/i2.md` },
      } }],
    };
    const s = labSources(map as unknown as Parameters<typeof labSources>[0]);
    expect(s.map((x) => [x.slug, x.kind, x.order, x.skip ?? ''])).toEqual([
      ['py-day-1-variables', 'python', 0, ''],
      ['py-day-1-variables-2', 'python', 1, ''],
      ['py-day-2', 'python', 2, 'the assignment is a Word file (copy its text into a challenge by hand)'],
      ['py-final-exam', 'python', 3, 'an exam (exams stay in the course)'],
      ['py-day-3', 'python', 4, 'no assignment or solution file'],
      ['py-day-4', 'python', 5, 'the solution is not a .py file'],
      ['git-day-01', 'git', 0, ''],
      ['git-day-02', 'git', 1, 'no instructions or starting repository file'],
    ]);
    expect(s[1].notes[0]).toContain('continues the code of an earlier lesson');
    expect(s[6]).toMatchObject({ instructionsUrl: `${RAW}/i.md`, starterRepoUrl: `${RAW}/seed.json`, validatorUrl: `${RAW}/v.json` });
    expect(s[6].solutionUrl).toBeUndefined();
    expect(labSources({})).toEqual([]);
  });

  const PY: LabSource = { course: 'py', title: 'Day 1: Variables', kind: 'python', slug: 'py-day-1', order: 3, notes: [] };
  test('[LABI-UNIT-003] pythonChallenge: the statement, the solution and one sample stdout test from the run; a draft that passes the server checks', () => {
    const { body, notes } = pythonChallenge(PY, { statement: '# Variables\r\nPrint 1 and 2.\r\n', solution: 'print(1)\nprint(2)\n' }, { output: '1\n2\n' });
    expect(body.statementMd).toBe('# Variables\nPrint 1 and 2.');
    expect(body.solution).toEqual({ code: 'print(1)\nprint(2)\n' });
    expect(body.checks).toEqual([{ id: 't1', name: 'Prints the expected output', visibility: 'sample', kind: 'stdout', stdin: '', expected: '1\n2', compare: 'trim' }]);
    expect(body).toMatchObject({ title: 'Day 1: Variables', difficulty: 'easy', order: 3, open: false, points: 10 });
    expect(notes).toEqual(['a worksheet of several questions: split it or edit the statement before publishing']);
    expect(() => { parseObject(body, challengeShape('python')); assertChallenge('python', body); }).not.toThrow();
  });

  test('[LABI-UNIT-004] pythonChallenge: a solution that fails or prints nothing is imported with a note; an empty statement falls back to the title', () => {
    const failed = pythonChallenge(PY, { statement: '  ', solution: 'input()' }, { output: '', failed: 'EOFError: EOF when reading a line' });
    expect(failed.notes[0]).toContain('did not run to the end without input (EOFError');
    expect(failed.body.statementMd).toBe('Day 1: Variables');
    expect(pythonChallenge(PY, { statement: 's', solution: 'x = 1' }, { output: '' }).notes[0]).toBe('the solution prints nothing; write the tests by hand');
    expect(pythonChallenge(PY, { statement: 's', solution: 'x' }, { output: 'y'.repeat(2500) }).notes[0]).toContain('prints a lot');
  });

  test('[LABI-UNIT-005] seedToRepo: an empty seed becomes an empty folder before git init; a seed with commits or not an object is refused', () => {
    expect(seedToRepo({ branch: 'main', branches: ['main'], files: {}, commits: [] })).toEqual({ commits: [], branches: {}, head: { branch: 'main' }, files: {}, initialized: false });
    expect(seedToRepo({ branch: 'trunk', files: { 'a.txt': 'x\r\n', n: 3 } })).toEqual({ commits: [], branches: {}, head: { branch: 'trunk' }, files: { 'a.txt': 'x\n' }, initialized: false });
    expect(seedToRepo({ branch: '-bad name' })).toMatchObject({ head: { branch: 'main' } });
    expect(seedToRepo({ commits: [{ id: 'a' }] })).toContain('has commits');
    expect(seedToRepo([])).toContain('not a JSON object');
    expect(seedToRepo(null)).toContain('not a JSON object');
  });

  test('[LABI-UNIT-006] gitChecks: expected state and validator steps map to rules, duplicates once, the first test is a sample, staged steps are reported', () => {
    const { checks, notes } = gitChecks(DAY01_EXPECTED, DAY01_VALIDATOR, 'main');
    expect(checks.map((c) => [c.id, c.visibility, c.kind === 'git-state' ? c.rule : c.kind === 'used-command' ? c.command : null])).toEqual([
      ['t1', 'sample', { type: 'head-on', branch: 'main' }],
      ['t2', 'hidden', { type: 'commit-count', branch: 'main', min: 1 }],
      ['t3', 'hidden', { type: 'commit-message-contains', branch: 'main', text: 'initial' }],
      ['t4', 'hidden', { type: 'file-exists', path: 'README.md' }],
      ['t5', 'hidden', 'git-init'],
      ['t6', 'hidden', 'git-add'],
      ['t7', 'hidden', 'git-commit'],
      ['t8', 'hidden', 'git-status'],
    ]);
    expect(notes).toEqual(['not imported: 1 "file is staged" step (the end state is checked instead)']);
    expect(gitChecks({ requiredStagedFiles: ['a', 'b'] }, null, 'main').notes).toEqual(['not imported: files that must be staged at the end (a, b)', 'no test could be read; add the tests by hand']);
    expect(gitChecks('nonsense', { steps: [{ check: 'commits_min', value: 2 }] }, 'trunk').checks[0]).toMatchObject({ visibility: 'sample', rule: { type: 'commit-count', branch: 'trunk', min: 2 } });
  });

  test('[LABI-UNIT-007] commandsFrom: numbered steps (text after the arrow dropped), code blocks, and a file block written with echo', () => {
    expect(commandsFrom(DAY01_INSTRUCTIONS)).toEqual(['git init', 'git status', "echo '# My project' > README.md", 'git add README.md', 'git commit -m "Initial commit"', 'git log --oneline']);
    expect(commandsFrom('Update `notes.txt`:\n```\nline one\nline two\n```')).toEqual(["echo 'line one' > notes.txt", "echo 'line two' >> notes.txt"]);
    expect(commandsFrom("Create `a.txt`:\n```\nit's\n```")).toEqual([]);           // a quote cannot be echoed safely: left for the author
    expect(commandsFrom('1. Open the folder\n2) ls -la\n```\nnpm install\n```')).toEqual(['ls -la']);
    expect(commandsFrom('')).toEqual([]);
  });

  const GIT: LabSource = { course: 'git', title: 'Day 01: First repository', kind: 'git', slug: 'git-day-01', order: 0, notes: ['from the course'] };
  test('[LABI-UNIT-008] gitChallenge: an empty folder, the solution file before the instructions, and the imported solution passes every test', () => {
    const solution = '```bash\ngit init\necho "# My project" > README.md\ngit add .\ngit commit -m "Initial commit"\ngit status\n```';
    const r = gitChallenge(GIT, { instructions: DAY01_INSTRUCTIONS, seed: { branch: 'main', commits: [] }, expected: DAY01_EXPECTED, validator: DAY01_VALIDATOR, solution });
    if ('skip' in r) throw new Error(r.skip);
    expect(r.body.starter).toEqual({ repo: { commits: [], branches: {}, head: { branch: 'main' }, files: {}, initialized: false } });
    expect(r.body.solution).toEqual({ commands: ['git init', 'echo "# My project" > README.md', 'git add .', 'git commit -m "Initial commit"', 'git status'] });
    expect(r.notes[0]).toBe('from the course');
    expect(() => { parseObject(r.body, challengeShape('git')); assertChallenge('git', r.body); }).not.toThrow();
    const repo = (r.body.starter as { repo: GitRepoState }).repo;
    expect(gradeGit(repo, r.body.checks as never, (r.body.solution as { commands: string[] }).commands).every((x) => x.pass)).toBe(true);
    // with no solution file the instructions are the solution, and they pass too
    const fromInstructions = gitChallenge(GIT, { instructions: DAY01_INSTRUCTIONS, seed: {}, expected: DAY01_EXPECTED, validator: DAY01_VALIDATOR });
    if ('skip' in fromInstructions) throw new Error(fromInstructions.skip);
    expect(gradeGit(repo, fromInstructions.body.checks as never, (fromInstructions.body.solution as { commands: string[] }).commands).every((x) => x.pass)).toBe(true);
  });

  test('[LABI-UNIT-009] gitChallenge: a seed with commits is skipped; no checks or commands give a working placeholder and notes', () => {
    expect(gitChallenge(GIT, { instructions: 'x', seed: { commits: [{}] } })).toEqual({ skip: 'the starting repository has commits; build it with the repository builder' });
    const r = gitChallenge(GIT, { instructions: 'Read the chapter.', seed: {} });
    if ('skip' in r) throw new Error(r.skip);
    expect(r.body.checks).toEqual([{ id: 't1', name: 'Repository started', visibility: 'sample', kind: 'used-command', command: 'git-init', mustUse: true }]);
    expect(r.body.solution).toEqual({ commands: ['git init'] });
    expect(r.notes).toEqual(['from the course', 'no test could be read; add the tests by hand', 'no commands found for the solution; record it with the solution recorder']);
    expect(() => { parseObject(r.body, challengeShape('git')); assertChallenge('git', r.body); }).not.toThrow();
  });

  test('[LABI-UNIT-010] trackDoc: a draft track tied to the course for the Practice link', () => {
    expect(trackDoc('python-for-beginners', 'python', 2)).toEqual({ title: 'Python For Beginners practice', kind: 'python', courseSlug: 'python-for-beginners', description: 'Practice for the Python For Beginners course, imported from its labs.', order: 2 });
  });

  const EMPTY: GitRepoState = { commits: [], branches: {}, head: { branch: 'main' }, files: {}, initialized: false };
  const play = (lines: string[], start: GitRepoState = EMPTY) => {
    let sim: GitSim = startGit(start);
    const outs: { output: string; ok: boolean }[] = [];
    for (const l of lines) { const r = runGit(sim, l); sim = r.sim; outs.push({ output: r.output, ok: r.ok }); }
    return { sim, outs, state: repoState(sim) };
  };
  test('[LABI-UNIT-011] git before init: every git command but init, help and version fails; plain files still work; init starts the repository', () => {
    const r = play(['git status', 'git add .', 'git --version', 'echo hi > a.txt', 'git init', 'git status']);
    expect(r.outs[0]).toEqual({ ok: false, output: 'fatal: not a git repository (or any of the parent directories): .git\nhint: run git init first' });
    expect(r.outs[1].ok).toBe(false);
    expect(r.outs[2].ok).toBe(true);
    expect(r.outs[3].ok).toBe(true);
    expect(r.outs[4]).toEqual({ ok: true, output: 'Initialized empty Git repository in /repo/.git/' });
    expect(r.outs[5].output).toContain('No commits yet');
    expect(r.outs[5].output).toContain('a.txt');
    expect(r.state.initialized).toBeUndefined();
    expect(play(['git status']).state.initialized).toBe(false);
  });

  test('[LABI-UNIT-012] an unborn branch: log says there are no commits, checkout -b renames it, the first commit creates the branch', () => {
    const r = play(['git init', 'git log', 'git checkout -b trunk', 'echo x > f.txt', 'git add f.txt', 'git commit -m "First"', 'git log --oneline']);
    expect(r.outs[1]).toMatchObject({ ok: false });
    expect(r.outs[1].output).toContain("your current branch 'main' does not have any commits yet");
    expect(r.outs[2].ok).toBe(true);
    expect(r.state.head).toEqual({ branch: 'trunk' });
    expect(Object.keys(r.state.branches)).toEqual(['trunk']);
    expect(r.state.commits).toHaveLength(1);
    expect(r.outs[6].output).toContain('First');
    // replay on the server gives the same end state
    expect(repoState(replayGit(EMPTY, ['git init', 'git checkout -b trunk', 'echo x > f.txt', 'git add f.txt', 'git commit -m "First"']).sim)).toEqual(r.state);
  });

  const TWO: GitRepoState = { commits: [{ id: 'c1', message: 'Initial commit', parents: [] }, { id: 'c2', message: 'Add README', parents: ['c1'] }], branches: { main: 'c2', side: 'c1' }, head: { branch: 'main' }, files: { 'README.md': '# x\n' } };
  test('[LABI-UNIT-013] new rules: a commit message anywhere on the branch (any case), and a file exists', () => {
    expect(evalGitRule(TWO, { type: 'commit-message-contains', branch: 'main', text: 'INITIAL' }).pass).toBe(true);
    expect(evalGitRule(TWO, { type: 'commit-message-contains', branch: 'side', text: 'readme' }).pass).toBe(false);
    expect(evalGitRule(TWO, { type: 'commit-message-contains', branch: 'nope', text: 'x' }).pass).toBe(false);
    expect(evalGitRule(TWO, { type: 'file-exists', path: 'README.md' }).pass).toBe(true);
    expect(evalGitRule(TWO, { type: 'file-exists', path: 'missing.txt' }).pass).toBe(false);
    expect(describeGitRule({ type: 'commit-message-contains', branch: 'main', text: 'fix' })).toMatch(/main.*fix/);
    expect(describeGitRule({ type: 'file-exists', path: 'a.txt' })).toContain('a.txt');
    const ok = (v: unknown) => (gitRule as (v: unknown) => { ok: boolean })(v).ok;
    expect(ok({ type: 'commit-message-contains', branch: 'main', text: 'fix' })).toBe(true);
    expect(ok({ type: 'file-exists', path: 'a.txt' })).toBe(true);
    expect(ok({ type: 'file-exists' })).toBe(false);
  });

  test('[LABI-UNIT-014] the starting repository: initialized only as false and only without commits; an unborn repository has no branches', () => {
    const starter = challengeShape('git').starter as (v: unknown) => { ok: boolean };
    expect(starter({ repo: EMPTY }).ok).toBe(true);
    expect(starter({ repo: { ...EMPTY, initialized: undefined } }).ok).toBe(true);        // initialised, no commits yet
    expect(starter({ repo: { ...EMPTY, initialized: true } }).ok).toBe(false);
    expect(starter({ repo: { ...TWO, initialized: false } }).ok).toBe(false);
    expect(starter({ repo: { ...EMPTY, branches: { main: 'c1' } } }).ok).toBe(false);
    expect(starter({ repo: { ...EMPTY, head: { detached: 'c1' } } }).ok).toBe(false);
  });

  test('[LABI-UNIT-015] admin fields: the empty folder parses, the two new rule types round-trip through the form', () => {
    expect(parseRepoJson(JSON.stringify(EMPTY_FOLDER_REPO))).toEqual(EMPTY_FOLDER_REPO);
    expect(parseRepoJson(JSON.stringify({ ...EMPTY_FOLDER_REPO, initialized: true }))).toBeNull();
    expect(parseRepoJson(JSON.stringify({ ...EMPTY_FOLDER_REPO, branches: { main: 'x' } }))).toBeNull();
    expect(GIT_RULE_TYPES.find((t) => t.type === 'commit-message-contains')?.fields).toEqual(['branch', 'text']);
    expect(GIT_RULE_TYPES.find((t) => t.type === 'file-exists')?.fields).toEqual(['path']);
    for (const rule of [{ type: 'commit-message-contains', branch: 'main', text: 'Initial' }, { type: 'file-exists', path: 'README.md' }]) {
      expect(JSON.parse(gitRuleFormToJson(gitRuleToForm(JSON.stringify(rule))))).toEqual(rule);
    }
  });

  test('[LABI-UNIT-016] labsReport: counts per challenge, learners solved once, pass rate and hints, no learner id in the rows', () => {
    const rows = labsReport(
      [
        { user_id: 'u1', challenge_slug: 'a', passed: 1, total: 3, hints_used: 2 },
        { user_id: 'u1', challenge_slug: 'a', passed: 3, total: 3, hints_used: 0 },
        { user_id: 'u1', challenge_slug: 'a', passed: 3, total: 3, hints_used: 1 },
        { user_id: 'u2', challenge_slug: 'a', passed: 2, total: 3, hints_used: 0 },
        { user_id: 'u3', challenge_slug: 'gone', passed: 0, total: 0, hints_used: -4 },
      ],
      [{ slug: 'a', title: 'Alpha', trackSlug: 't', status: 'published' }, { slug: 'b', title: 'Beta', trackSlug: 't', status: 'draft' }],
    );
    expect(rows).toEqual([
      { challenge: 'a', title: 'Alpha', track: 't', status: 'published', attempts: 4, learners: 2, solved: 1, passRate: 50, avgHints: 0.8 },
      { challenge: 'gone', title: '(deleted challenge)', track: '', status: 'deleted', attempts: 1, learners: 1, solved: 0, passRate: 0, avgHints: 0 },
      { challenge: 'b', title: 'Beta', track: 't', status: 'draft', attempts: 0, learners: 0, solved: 0, passRate: 0, avgHints: 0 },
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/u1|u2|u3/);
    expect(labsReport([], [])).toEqual([]);
    expect(isReport('labs')).toBe(true);
  });

  test('[LABI-UNIT-017] practiceTrack: the live track of the course with challenges, or nothing; catalogView carries the course', () => {
    const tracks: CatalogTrack[] = [
      { slug: 'empty', title: 'Empty', kind: 'python', description: '', courseSlug: 'py', challenges: [] },
      { slug: 'py-practice', title: 'Python practice', kind: 'python', description: '', courseSlug: 'py', challenges: [{ slug: 'a', title: 'A', difficulty: 'easy', points: 10, tags: [], open: true }] },
      { slug: 'other', title: 'Other', kind: 'python', description: '', challenges: [{ slug: 'b', title: 'B', difficulty: 'easy', points: 10, tags: [], open: false }] },
    ];
    expect(practiceTrack(tracks, 'py')).toEqual({ slug: 'py-practice', title: 'Python practice', href: '/labs#py-practice', challenges: 1 });
    expect(practiceTrack(tracks, 'git')).toBeNull();
    expect(practiceTrack([], 'py')).toBeNull();
    const body = { title: 'A', difficulty: 'easy', tags: [], points: 10, order: 0, open: false, statementMd: 's', hints: [], starter: { code: '' }, checks: [], solution: { code: '' } };
    const view = catalogView(
      [{ slug: 't1', status: 'published', doc: { title: 'T1', kind: 'python', courseSlug: 'py' } }, { slug: 't2', status: 'published', doc: { title: 'T2', kind: 'python' } }] as never,
      [{ slug: 'c1', status: 'published', version: 1, doc: { trackSlug: 't1', kind: 'python', published: body } }, { slug: 'c2', status: 'published', version: 1, doc: { trackSlug: 't2', kind: 'python', published: body } }] as never,
    );
    expect(view.map((t) => [t.slug, t.courseSlug])).toEqual([['t1', 'py'], ['t2', undefined]]);
    expect('courseSlug' in view[1]).toBe(false);
  });

  test('[LABI-UNIT-019] a missing attempts table is recognised from Postgres (42P01) and from Supabase\'s PostgREST (PGRST205); other errors are not', () => {
    expect(isMissingTable({ code: 'PGRST205' })).toBe(true);
    expect(isMissingTable({ code: '42P01' })).toBe(true);
    expect(isMissingTable({ code: '23505' })).toBe(false);
    expect(isMissingTable({})).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });

  test('[LABI-UNIT-018] import summary: preview counts, then what was imported, what needs tests, what failed and what is left', () => {
    const item = (action: ImportResult['results'][number]['action'], passes?: boolean) => ({ slug: `${action}-${passes}`, title: action, course: 'c', kind: 'python', action, notes: [], ...(passes === undefined ? {} : { passes }) });
    expect(importSummary({ dryRun: true, created: 0, remaining: 2, results: [item('create'), { ...item('create'), slug: 'x' }, item('exists'), item('skipped')] }))
      .toBe('Preview, nothing was written: 2 ready to import, 1 already in Labs, 1 not imported.');
    expect(importSummary({ dryRun: false, created: 2, remaining: 1, results: [item('created', true), item('created', false), item('failed'), item('create')] }))
      .toBe('2 imported: 1 ready to publish, 1 needs tests, 1 failed. 1 still ready to import.');
    expect(importSummary({ dryRun: false, created: 1, remaining: 0, results: [item('created', true)] })).toBe('1 imported: 1 ready to publish, 0 need tests. Nothing is left to import.');
  });

  test('[LABI-UNIT-020] every row state has a plain label and a next step, and the legend explains each label', () => {
    expect(importState({ action: 'create' })).toEqual({ label: 'Ready to import', next: 'Tick it and import', tone: 'ready' });
    expect(importState({ action: 'created', passes: true })).toMatchObject({ label: 'Imported, ready to publish', tone: 'good' });
    expect(importState({ action: 'created', passes: false })).toMatchObject({ label: 'Imported, needs tests', next: 'Add tests with input, then publish', tone: 'warn' });
    expect(importState({ action: 'exists' })).toMatchObject({ label: 'Already in Labs' });
    expect(importState({ action: 'skipped' })).toMatchObject({ label: 'Not imported', next: 'See the reason' });
    expect(importState({ action: 'failed' })).toMatchObject({ label: 'Import failed', tone: 'bad' });
    const labels = (['create', 'exists', 'skipped', 'failed'] as const).map((a) => importState({ action: a }).label)
      .concat(importState({ action: 'created', passes: true }).label, importState({ action: 'created', passes: false }).label);
    expect(IMPORT_LEGEND.map((l) => l.label).sort()).toEqual(labels.sort());
  });

  test('[LABI-UNIT-021] ticked labs go in calls of 5, without repeats, and the progress line counts them', () => {
    const s = Array.from({ length: 13 }, (_, i) => `lab-${i}`);
    expect(importBatches(s).map((b) => b.length)).toEqual([5, 5, 3]);
    expect(importBatches(['a', 'b', 'a'])).toEqual([['a', 'b']]);
    expect(importBatches([])).toEqual([]);
    expect(importProgress(0, 5, 13)).toBe('Importing 1 to 5 of 13');
    expect(importProgress(10, 3, 13)).toBe('Importing 11 to 13 of 13');
  });

  test('[LABI-UNIT-022] merging the answers keeps what this session imported when a later call reports it as already in Labs', () => {
    const row = (slug: string, action: ImportResult['results'][number]['action'], passes?: boolean) => ({ slug, title: slug, course: 'c', kind: 'python', action, notes: [], ...(passes === undefined ? {} : { passes }) });
    const first: ImportResult = { dryRun: false, created: 2, remaining: 2, results: [row('a', 'created', true), row('b', 'created', false), row('c', 'create'), row('d', 'create')] };
    const second: ImportResult = { dryRun: false, created: 1, remaining: 1, results: [row('a', 'exists'), row('b', 'exists'), row('c', 'created', true), row('d', 'create')] };
    const m = mergeImport(first, second);
    expect(m.results.map((r) => [r.slug, r.action])).toEqual([['a', 'created'], ['b', 'created'], ['c', 'created'], ['d', 'create']]);
    expect(m.results[1].passes).toBe(false);
    expect(m).toMatchObject({ dryRun: false, created: 3, remaining: 1 });
    expect(mergeImport(null, second)).toMatchObject({ created: 1, remaining: 1 });
  });

  test('[LABI-UNIT-023] the import request: slugs need apply, and every slug must be in the data files', () => {
    const sources = [{ slug: 'a' }, { slug: 'b' }];
    expect(importRequestProblem({ apply: false }, sources)).toBeNull();
    expect(importRequestProblem({ apply: true }, sources)).toBeNull();
    expect(importRequestProblem({ apply: true, slugs: ['a', 'b'] }, sources)).toBeNull();
    expect(importRequestProblem({ apply: false, slugs: ['a'] }, sources)).toContain('slugs only go with apply');
    expect(importRequestProblem({ apply: true, slugs: ['a', 'zz', 'yy'] }, sources)).toBe('Not in the data files: zz, yy');
    expect(pythonChallenge({ course: 'c', title: 'T', kind: 'python', slug: 't', order: 0, notes: [] }, { statement: 'Q', solution: 'print(1)' }, { output: '1' }).notes).toEqual([WORKSHEET_NOTE]);
  });
});
