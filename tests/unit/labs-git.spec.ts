import { test, expect } from '@playwright/test';
import { MAX_FILES, MAX_LOG, replayGit, repoState, runGit, startGit, words, type GitSim } from '../../lib/labs/gitSim';
import { gradeGit } from '../../lib/labs/gradeCommands';
import { describeCheck, describeFsRule, describeGitRule } from '../../lib/labs/describe';
import { graphLayout } from '../../lib/labs/graphLayout';
import { LEARNER_KINDS, keepGuest, parseSubmit, readGuest, submittedText } from '../../lib/labs/learner';
import { evalUsedCommand, gitSubcommands } from '../../lib/labs/evaluate';
import { challengeShape } from '../../lib/labs/schema';
import type { Check, GitRepoState } from '../../lib/labs/types';

// Open Labs slice L4: the pure git simulator and the command grader (docs/architecture/open-labs.md section 16).
const START: GitRepoState = { commits: [{ id: 'c1', message: 'Initial commit', parents: [] }], branches: { main: 'c1' }, head: { branch: 'main' }, files: { 'README.md': '# Project\n' } };
const run = (lines: string[], start = START) => {
  let sim: GitSim = startGit(start);
  const outs: { output: string; ok: boolean }[] = [];
  for (const l of lines) { const r = runGit(sim, l); sim = r.sim; outs.push({ output: r.output, ok: r.ok }); }
  return { sim, outs, state: repoState(sim), last: outs[outs.length - 1] };
};

test.describe('Open Labs git simulator (L4) @unit', () => {
  test('[LABG-UNIT-001] shell words: quotes, redirects, an unclosed quote is refused', () => {
    expect(words('git commit -m "first commit"')).toEqual(['git', 'commit', '-m', 'first commit']);
    expect(words("echo 'a b' >> notes.txt")).toEqual(['echo', 'a b', '>>', 'notes.txt']);
    expect(words('echo hi>f.txt')).toEqual(['echo', 'hi', '>', 'f.txt']);
    expect(words('git commit -m "x')).toBeNull();
    expect(words('   ')).toEqual([]);
  });

  test('[LABG-UNIT-002] add and commit: status shows each stage, the commit moves the branch, ids are the same on every run', () => {
    const a = run(['echo "hello" > hello.txt', 'git status']);
    expect(a.last.output).toContain('Untracked files:\n\thello.txt');
    const b = run(['echo "hello" > hello.txt', 'git add hello.txt', 'git status']);
    expect(b.last.output).toContain('Changes to be committed:\n\tnew file:   hello.txt');
    const c = run(['echo "hello" > hello.txt', 'git add .', 'git commit -m "Add hello"', 'git status']);
    expect(c.outs[2].output).toMatch(/^\[main [0-9a-f]{7}\] Add hello\n 1 file changed$/);
    expect(c.last.output).toBe('On branch main\nnothing to commit, working tree clean');
    expect(c.state.commits).toHaveLength(2);
    expect(c.state.commits[1].parents).toEqual(['c1']);
    expect(c.state.branches.main).toBe(c.state.commits[1].id);
    const again = run(['echo "hello" > hello.txt', 'git add .', 'git commit -m "Add hello"']);
    expect(again.state.commits[1].id).toBe(c.state.commits[1].id);   // deterministic: the server replay gets the same ids as the browser
    expect(c.state.commits[1].id).toMatch(/^[a-z0-9][a-z0-9_-]*$/);
  });

  test('[LABG-UNIT-003] commit refusals: nothing staged, empty message, unknown option; -am stages tracked files only', () => {
    expect(run(['git commit -m "x"']).last).toMatchObject({ ok: false, output: expect.stringContaining('nothing to commit') });
    expect(run(['echo a > a.txt', 'git add .', 'git commit -m ""']).last.ok).toBe(false);
    expect(run(['echo a > a.txt', 'git add .', 'git commit']).last.ok).toBe(false);
    expect(run(['echo a > a.txt', 'git add .', 'git commit --amend -m x']).last.ok).toBe(false);
    const am = run(['echo "more" >> README.md', 'echo new > new.txt', 'git commit -am "Update readme"', 'git status']);
    expect(am.outs[2].ok).toBe(true);
    expect(am.last.output).toContain('Untracked files:\n\tnew.txt');
    expect(am.last.output).not.toContain('README.md');
  });

  test('[LABG-UNIT-004] branches: create, list, switch with -c and -b, refuse bad and duplicate names, delete rules', () => {
    const r = run(['git branch feature', 'git branch', 'git switch -c fix/login', 'git checkout -b feature', 'git branch "bad name"', 'git branch -d fix/login', 'git checkout main', 'git branch -d fix/login', 'git branch -d main']);
    expect(r.outs[1].output).toBe('  feature\n* main');
    expect(r.outs[2]).toMatchObject({ ok: true, output: "Switched to a new branch 'fix/login'" });
    expect(r.outs[3]).toMatchObject({ ok: false, output: "fatal: a branch named 'feature' already exists" });
    expect(r.outs[4].ok).toBe(false);
    expect(r.outs[5].output).toContain('checked out');
    expect(r.outs[7]).toMatchObject({ ok: true });
    expect(r.outs[8].ok).toBe(false);
    expect(r.state.branches).toEqual({ main: 'c1', feature: 'c1' });
    expect(r.state.head).toEqual({ branch: 'main' });
  });

  test('[LABG-UNIT-005] an unmerged branch needs -D; -m renames the current branch', () => {
    const r = run(['git switch -c work', 'echo w > w.txt', 'git add .', 'git commit -m "Work"', 'git switch main', 'git branch -d work', 'git branch -D work', 'git branch -m trunk']);
    expect(r.outs[5]).toMatchObject({ ok: false, output: expect.stringContaining('not fully merged') });
    expect(r.outs[6].ok).toBe(true);
    expect(r.state.branches).toEqual({ trunk: 'c1' });
    expect(r.state.head).toEqual({ branch: 'trunk' });
  });

  test('[LABG-UNIT-006] switching carries uncommitted work, refuses when it would be overwritten, and changes the files', () => {
    const carry = run(['git switch -c feature', 'echo x > x.txt', 'git switch main', 'ls']);
    expect(carry.outs[2].ok).toBe(true);
    expect(carry.last.output).toContain('x.txt');
    const clash = run(['git switch -c feature', 'echo "v2" > README.md', 'git commit -am "v2"', 'git switch main', 'echo "local" > README.md', 'git switch feature']);
    expect(clash.last).toMatchObject({ ok: false, output: expect.stringContaining('would be overwritten') });
    const files = run(['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'ls']);
    expect(files.last.output).toBe('README.md');
  });

  test('[LABG-UNIT-007] merge: up to date, fast-forward, a merge commit with two parents, --no-ff, and a conflict changes nothing', () => {
    expect(run(['git branch other', 'git merge other']).last.output).toBe('Already up to date.');
    const ff = run(['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'git merge feature']);
    expect(ff.last.output).toContain('Fast-forward');
    expect(ff.state.branches.main).toBe(ff.state.branches.feature);
    expect(ff.state.files['f.txt']).toBe('f\n');
    const three = run(['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'echo m > m.txt', 'git add .', 'git commit -m "M"', 'git merge feature']);
    const merge = three.state.commits[three.state.commits.length - 1];
    expect(merge.parents).toHaveLength(2);
    expect(merge.message).toBe("Merge branch 'feature' into main");
    expect(Object.keys(three.state.files).sort()).toEqual(['README.md', 'f.txt', 'm.txt']);
    const noff = run(['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'git merge --no-ff -m "Merge feature" feature']);
    expect(noff.state.commits.at(-1)).toMatchObject({ message: 'Merge feature', parents: [expect.any(String), expect.any(String)] });
    const conflict = run(['git switch -c a', 'echo a > README.md', 'git commit -am "A"', 'git switch main', 'echo b > README.md', 'git commit -am "B"', 'git merge a']);
    expect(conflict.last).toMatchObject({ ok: false, output: expect.stringContaining('CONFLICT (content): Merge conflict in README.md') });
    expect(conflict.state.commits).toHaveLength(3);
    const dirty = run(['git branch x', 'echo d > d.txt', 'git switch -c y', 'git switch main', 'git merge y']);
    expect(dirty.last.ok).toBe(false);
  });

  test('[LABG-UNIT-008] a merge keeps a deletion made on one side (not a conflict)', () => {
    const r = run(['echo k > keep.txt', 'echo g > gone.txt', 'git add .', 'git commit -m "Two files"', 'git switch -c clean', 'git rm gone.txt', 'git commit -m "Remove"', 'git switch main', 'echo n > n.txt', 'git add .', 'git commit -m "N"', 'git merge clean']);
    expect(r.last.ok).toBe(true);
    expect(Object.keys(r.state.files).sort()).toEqual(['README.md', 'keep.txt', 'n.txt']);
  });

  test('[LABG-UNIT-009] reset (soft, mixed, hard, a path), restore, rm --cached, mv', () => {
    const base = ['echo a > a.txt', 'git add .', 'git commit -m "A"'];
    const soft = run([...base, 'git reset --soft HEAD~1', 'git status']);
    expect(soft.state.branches.main).toBe('c1');
    expect(soft.last.output).toContain('new file:   a.txt');
    const hard = run([...base, 'git reset --hard HEAD~1']);
    expect(hard.last.output).toBe('HEAD is now at c1 Initial commit');
    expect(hard.state.files).toEqual({ 'README.md': '# Project\n' });
    const unstage = run(['echo a > a.txt', 'git add a.txt', 'git reset a.txt', 'git status']);
    expect(unstage.last.output).toContain('Untracked files:\n\ta.txt');
    const restore = run(['echo changed > README.md', 'git restore README.md', 'cat README.md']);
    expect(restore.last.output).toBe('# Project');
    const staged = run(['echo changed > README.md', 'git add .', 'git restore --staged README.md', 'git status']);
    expect(staged.last.output).toContain('Changes not staged for commit:\n\tmodified:   README.md');
    const cached = run([...base, 'git rm --cached a.txt', 'git status']);
    expect(cached.last.output).toContain('deleted:   a.txt');
    expect(cached.state.files['a.txt']).toBe('a\n');
    const moved = run(['git mv README.md DOCS.md', 'git commit -m "Rename"', 'ls']);
    expect(moved.last.output).toBe('DOCS.md');
  });

  test('[LABG-UNIT-010] log, show, diff, detached HEAD and shell commands', () => {
    const r = run(['echo a > a.txt', 'git add .', 'git commit -m "Add a"', 'git log --oneline']);
    expect(r.last.output.split('\n')).toEqual([`${r.state.branches.main} (HEAD -> main) Add a`, 'c1 Initial commit']);
    expect(run(['git show']).last.output).toContain('Initial commit');
    expect(run(['echo more >> README.md', 'git diff']).last.output).toContain('+more');
    const det = run(['echo a > a.txt', 'git add .', 'git commit -m "A"', 'git checkout c1', 'git status']);
    expect(det.state.head).toEqual({ detached: 'c1' });
    expect(det.last.output).toContain('HEAD detached at c1');
    expect(run(['pwd']).last.output).toBe('/repo');
    expect(run(['cat nope']).last.ok).toBe(false);
    expect(run(['sudo rm -rf /']).last).toMatchObject({ ok: false, output: expect.stringContaining('command not found') });
    expect(run(['git rebase main']).last).toMatchObject({ ok: false, output: expect.stringContaining('not a git command in this lab') });
    expect(run(['git log nope']).last.ok).toBe(false);
  });

  test('[LABG-UNIT-011] limits: long commands, too many files, too large files; the end state always passes the L1 validator', () => {
    expect(run(['echo ' + 'x'.repeat(400)]).last.ok).toBe(false);
    const many = Array.from({ length: MAX_FILES + 2 }, (_, i) => `touch f${i}.txt`);
    const big = run(many);
    expect(Object.keys(big.state.files).length).toBe(MAX_FILES);
    expect(big.last.ok).toBe(false);
    const huge = run(Array.from({ length: 80 }, () => `echo ${'y'.repeat(290)} >> big.txt`));
    expect(huge.last.ok).toBe(false);
    for (const s of [big.state, huge.state, run(['git switch -c a', 'echo a > a.txt', 'git add .', 'git commit -m "A\\nB"', 'git switch main', 'git merge --no-ff a']).state]) {
      expect((challengeShape('git').starter as (v: unknown) => { ok: boolean })({ repo: s }).ok).toBe(true);
    }
  });

  test('[LABG-UNIT-012] replay ignores clear, stops at the log cap, and never changes the starting repository', () => {
    const start = JSON.parse(JSON.stringify(START));
    const r = replayGit(start, ['clear', 'git switch -c x', ...Array.from({ length: MAX_LOG + 5 }, () => 'git status'), 'git switch -c late']);
    expect(r.state.branches).toEqual({ main: 'c1', x: 'c1' });
    expect(r.outputs).toHaveLength(MAX_LOG);
    expect(start).toEqual(START);
  });

  test('[LABG-UNIT-013] grading: git rules on the replayed state, used-command with git-<sub>, wrong kinds fail', () => {
    const checks: Check[] = [
      { id: 'b', name: 'branch', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'feature' } },
      { id: 'm', name: 'merged', visibility: 'hidden', kind: 'git-state', rule: { type: 'merged', branch: 'feature', into: 'main' } },
      { id: 'u', name: 'used merge', visibility: 'hidden', kind: 'used-command', command: 'git-merge', mustUse: true },
      { id: 'n', name: 'no reset', visibility: 'hidden', kind: 'used-command', command: 'git-reset', mustUse: false },
      { id: 'x', name: 'wrong', visibility: 'hidden', kind: 'stdout', expected: '', compare: 'trim' },
    ];
    const good = ['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'git merge feature'];
    expect(gradeGit(START, checks, good).map((r) => r.pass)).toEqual([true, true, true, true, false]);
    expect(gradeGit(START, checks, ['git branch feature']).map((r) => r.pass)).toEqual([true, true, false, true, false]);   // an empty branch counts as merged
    expect(gradeGit(START, checks, [...good, 'git reset --soft HEAD']).find((r) => r.id === 'n')!.pass).toBe(false);
    expect(gitSubcommands(['git switch -c a && git merge a', 'git --version', 'ls'])).toEqual(['switch', 'merge']);
    expect(evalUsedCommand(['git merge x'], { command: 'merge', mustUse: true }).pass).toBe(false);   // plain words still mean the first word
  });

  test('[LABG-UNIT-014] tests in plain words for the sample list', () => {
    expect(describeCheck({ id: 'a', name: 'n', visibility: 'sample', kind: 'git-state', rule: { type: 'branch-exists', name: 'feature' } })).toBe('Branch feature exists');
    expect(describeCheck({ id: 'a', name: 'n', visibility: 'sample', kind: 'git-state', rule: { type: 'merged', branch: 'feature', into: 'main' } })).toBe('Branch feature is merged into main');
    expect(describeGitRule({ type: 'commit-count', branch: 'main', min: 2, max: 2 })).toBe('Branch main has exactly 2 commits');
    expect(describeGitRule({ type: 'commit-count', branch: 'main', min: 3 })).toBe('Branch main has at least 3 commits');
    expect(describeGitRule({ type: 'commit-count', branch: 'main', max: 5 })).toBe('Branch main has at most 5 commits');
    expect(describeGitRule({ type: 'file-contains', path: 'a.txt', text: 'x'.repeat(60) })).toContain('…');
    expect(describeCheck({ id: 'a', name: 'n', visibility: 'sample', kind: 'used-command', command: 'git-merge', mustUse: true })).toBe('You use git merge');
    expect(describeCheck({ id: 'a', name: 'n', visibility: 'sample', kind: 'used-command', command: 'rm', mustUse: false })).toBe('You do not use rm');
    expect(describeFsRule({ type: 'mode', path: '/a', mode: '600' })).toBe('/a has mode 600');
  });

  test('[LABG-UNIT-015] graph layout: main takes the first lane, a branch its own lane, newest commit on top, every commit placed', () => {
    const r = run(['git switch -c feature', 'echo f > f.txt', 'git add .', 'git commit -m "F"', 'git switch main', 'echo m > m.txt', 'git add .', 'git commit -m "M"', 'git merge feature']).state;
    const g = graphLayout(r);
    expect(g.rows[0].id).toBe(r.branches.main);                  // the merge commit is newest
    expect(g.lane.get(r.branches.main)).toBe(0);
    expect(g.lane.get(r.branches.feature)).toBe(1);
    expect(g.lane.get('c1')).toBe(0);
    expect(g.lanes).toBe(2);
    expect(r.commits.every((c) => g.lane.has(c.id) && g.row.has(c.id))).toBe(true);
    const lone = graphLayout({ ...START, commits: [...START.commits, { id: 'orphan', message: 'x', parents: [] }] });
    expect(lone.lane.get('orphan')).toBe(1);
  });

  test('[LABG-UNIT-016] learner Submit for git: a command list is taken and capped; code and commands together are refused; the kept guest answer may be commands', () => {
    expect(parseSubmit({ commands: ['git status', 'git switch -c a'] })).toEqual({ ok: true, value: { commands: ['git status', 'git switch -c a'], claim: false, hintsUsed: 0, durationMs: 0 } });
    for (const bad of [{ commands: [] }, { commands: 'git status' }, { commands: [5] }, { commands: ['a\nb'] }, { commands: ['x'.repeat(301)] }, { commands: Array(201).fill('ls') }, { code: 'x', commands: ['ls'] }]) {
      expect(parseSubmit(bad).ok, JSON.stringify(bad).slice(0, 40)).toBe(false);
    }
    expect(submittedText({ commands: ['a', 'b'], claim: false, hintsUsed: 0, durationMs: 0 })).toBe('a\nb');
    expect(submittedText({ code: 'print(1)', claim: false, hintsUsed: 0, durationMs: 0 })).toBe('print(1)');
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    keepGuest(store, { slug: 'g', trackSlug: 't', commands: ['git switch -c a'], result: { passed: 1, total: 1, score: 10 }, at: 1 });
    expect(readGuest(store, 2)?.commands).toEqual(['git switch -c a']);
    m.set('labs:guest-submission', JSON.stringify({ slug: 'g', trackSlug: 't', commands: [], result: { passed: 1, total: 1, score: 1 }, at: 1 }));
    expect(readGuest(store, 2)).toBeNull();
    expect(LEARNER_KINDS).toEqual(['python', 'git', 'linux']);   // linux joined in slice L5
  });
});

