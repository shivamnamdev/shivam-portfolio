import { test, expect } from '@playwright/test';
import { HELP, MAX_LOG, applyMode, globMatch, listTree, promptOf, replayLinux, runLinux, startLinux, starterOf, treeOf, type LinuxSim } from '../../lib/labs/linuxSim';
import { lookup } from '../../lib/labs/evaluate';
import { challengeShape, challengeProblems } from '../../lib/labs/schema';
import type { FsNode, LinuxStarter } from '../../lib/labs/types';

// Open Labs slice L5: the Linux simulator (docs/architecture/open-labs.md sections 6 and 17).
const START: LinuxStarter = {
  tree: { dir: {
    home: { dir: { learner: { dir: {
      'notes.txt': { file: 'apple\nbanana\napple pie\ncherry\n' },
      'todo.md': { file: '# Todo\n- buy milk\n' },
      '.secret': { file: 'hidden\n' },
      logs: { dir: { 'a.log': { file: 'ERROR one\nok\nerror two\n' }, 'b.log': { file: 'ok\n' } } },
    } } } },
    etc: { dir: { hosts: { file: '127.0.0.1 localhost\n' } } },
  } },
  cwd: '/home/learner',
};
// Runs commands one by one and returns the last output and the final state.
function run(cmds: string[], start: LinuxStarter = START) {
  let sim: LinuxSim = startLinux(start);
  let last = { output: '', ok: true };
  const all: string[] = [];
  for (const c of cmds) { const r = runLinux(sim, c); sim = r.sim; last = r; all.push(r.output); }
  return { sim, out: last.output, ok: last.ok, all };
}
const file = (sim: LinuxSim, p: string) => { const n = lookup(treeOf(sim), p); return n && 'file' in n ? n.file : null; };
const kind = (sim: LinuxSim, p: string) => { const n = lookup(treeOf(sim), p); return n ? ('dir' in n ? 'dir' : 'file') : null; };

test.describe('Open Labs Linux simulator (L5) @unit', () => {
  test('[LABX-UNIT-001] start, prompt, pwd, cd and the tree round trip', () => {
    const s = startLinux(START);
    expect(s.cwd).toBe('/home/learner');
    expect(s.home).toBe('/home/learner');
    expect(promptOf(s)).toBe('learner@labs:~$');
    expect(treeOf(s)).toEqual(START.tree);                                   // default modes are not written back
    expect(starterOf(s)).toEqual(START);
    expect(run(['cd logs', 'pwd']).out).toBe('/home/learner/logs');
    expect(promptOf(run(['cd logs']).sim)).toBe('learner@labs:~/logs$');
    expect(run(['cd /etc', 'cd ..', 'pwd']).out).toBe('/');
    expect(run(['cd /etc', 'cd', 'pwd']).out).toBe('/home/learner');
    expect(run(['cd /etc', 'cd ~/logs', 'pwd']).out).toBe('/home/learner/logs');
    expect(run(['cd /etc', 'cd -']).out).toBe('/home/learner');
    expect(run(['cd nope'])).toMatchObject({ out: 'cd: nope: No such file or directory', ok: false });
    expect(run(['cd notes.txt']).out).toBe('cd: notes.txt: Not a directory');
    expect(run(['cd a b']).out).toBe('cd: too many arguments');
    expect(startLinux({ tree: { dir: {} }, cwd: '/missing' }).cwd).toBe('/');  // a bad starting folder falls back to /
  });

  test('[LABX-UNIT-002] ls: plain, hidden, long, several targets, errors', () => {
    expect(run(['ls']).out).toBe('logs\nnotes.txt\ntodo.md');
    expect(run(['ls -a']).out).toBe('.\n..\n.secret\nlogs\nnotes.txt\ntodo.md');
    expect(run(['ls -l logs']).out).toBe('-rw-r--r-- 1 learner learner    23 a.log\n-rw-r--r-- 1 learner learner     3 b.log');
    expect(run(['ls -F']).out).toBe('logs/\nnotes.txt\ntodo.md');
    expect(run(['ls notes.txt logs']).out).toBe('notes.txt\n\nlogs:\na.log\nb.log');
    expect(run(['ls nope'])).toMatchObject({ out: "ls: cannot access 'nope': No such file or directory", ok: false });
    expect(run(['ls -z']).out).toContain("invalid option -- 'z'");
  });

  test('[LABX-UNIT-003] files: echo with > and >>, cat, touch, quotes and escapes', () => {
    const r = run(['echo "hello  world" > a.txt', "echo 'second $HOME' >> a.txt", 'echo third\\ word >> a.txt', 'cat a.txt']);
    expect(r.out).toBe("hello  world\nsecond $HOME\nthird word");
    expect(file(r.sim, '/home/learner/a.txt')).toBe('hello  world\nsecond $HOME\nthird word\n');
    expect(run(['echo $HOME and $USER in $PWD']).out).toBe('/home/learner and learner in /home/learner');
    expect(run(['echo -n hi > n.txt']).sim.fs['/home/learner/n.txt']).toEqual({ text: 'hi', mode: '644' });
    expect(run(['echo -e "a\\tb\\nc"']).out).toBe('a\tb\nc');
    expect(run(['cat -n todo.md']).out).toBe('     1\t# Todo\n     2\t- buy milk');
    expect(run(['cat nope todo.md'])).toMatchObject({ out: '# Todo\n- buy milk\ncat: nope: No such file or directory', ok: false });
    expect(run(['cat logs']).out).toBe('cat: logs: Is a directory');
    const t = run(['touch x y', 'touch notes.txt']);
    expect(file(t.sim, '/home/learner/x')).toBe('');
    expect(file(t.sim, '/home/learner/notes.txt')).toBe('apple\nbanana\napple pie\ncherry\n');   // touch keeps content
    expect(run(['touch no/dir/f']).out).toBe("touch: cannot touch 'no/dir/f': No such file or directory");
    expect(run(['echo hi > logs']).out).toBe('bash: logs: Is a directory');
    expect(run(['echo "open']).out).toContain('quote is not closed');
    expect(run(['echo hi # a comment']).out).toBe('hi');
  });

  test('[LABX-UNIT-004] folders: mkdir (-p), rmdir, rm (-r -f) and the folder you are in', () => {
    expect(kind(run(['mkdir projects']).sim, '/home/learner/projects')).toBe('dir');
    expect(run(['mkdir a/b']).out).toBe("mkdir: cannot create directory 'a/b': No such file or directory");
    expect(kind(run(['mkdir -p a/b/c']).sim, '/home/learner/a/b/c')).toBe('dir');
    expect(run(['mkdir logs']).out).toBe("mkdir: cannot create directory 'logs': File exists");
    expect(run(['mkdir -p logs']).ok).toBe(true);
    expect(run(['rmdir logs']).out).toBe("rmdir: failed to remove 'logs': Directory not empty");
    expect(kind(run(['mkdir e', 'rmdir e']).sim, '/home/learner/e')).toBeNull();
    expect(run(['rm logs']).out).toBe("rm: cannot remove 'logs': Is a directory");
    const r = run(['rm -r logs', 'rm notes.txt']);
    expect(kind(r.sim, '/home/learner/logs')).toBeNull();
    expect(Object.keys(r.sim.fs).some((k) => k.startsWith('/home/learner/logs'))).toBe(false);
    expect(kind(r.sim, '/home/learner/notes.txt')).toBeNull();
    expect(run(['rm nope']).out).toBe("rm: cannot remove 'nope': No such file or directory");
    expect(run(['rm -f nope']).ok).toBe(true);
    expect(run(['rm -rf /']).out).toContain("dangerous to operate recursively on '/'");
    expect(run(['cd logs', 'rm -r ../logs']).out).toContain('cd out of it first');
    expect(run(['rm -rf ~']).out).toContain('cd out of it first');
  });

  test('[LABX-UNIT-005] cp and mv: into a folder, rename, -r, into itself, missing', () => {
    const r = run(['mkdir backup', 'cp notes.txt todo.md backup', 'cp notes.txt n2.txt', 'mv todo.md done.md']);
    expect(file(r.sim, '/home/learner/backup/notes.txt')).toContain('banana');
    expect(file(r.sim, '/home/learner/backup/todo.md')).toBe('# Todo\n- buy milk\n');
    expect(file(r.sim, '/home/learner/n2.txt')).toContain('cherry');
    expect(kind(r.sim, '/home/learner/todo.md')).toBeNull();
    expect(file(r.sim, '/home/learner/done.md')).toBe('# Todo\n- buy milk\n');
    expect(run(['cp logs old']).out).toBe("cp: -r not specified; omitting directory 'logs'");
    const d = run(['cp -r logs old', 'mv old /nope/x']);
    expect(file(d.sim, '/home/learner/old/a.log')).toContain('ERROR one');
    expect(d.out).toBe("mv: cannot create '/nope/x': No such file or directory");
    expect(run(['mkdir m', 'mv logs m', 'ls m/logs']).out).toBe('a.log\nb.log');
    expect(run(['cp -r logs logs/inner']).out).toContain('into itself');
    expect(run(['cp a b c']).out).toBe("cp: target 'c' is not a directory");
    expect(run(['cp nope x']).out).toBe("cp: cannot stat 'nope': No such file or directory");
    expect(run(['mv notes.txt']).out).toBe("mv: missing destination file operand after 'notes.txt'");
    expect(run(['cd logs', 'mv ../logs ../l2']).out).toContain('cd out of it first');
  });

  test('[LABX-UNIT-006] text tools: head, tail, wc, sort, uniq, cut, tee', () => {
    expect(run(['head -n 2 notes.txt']).out).toBe('apple\nbanana');
    expect(run(['head -1 notes.txt']).out).toBe('apple');
    expect(run(['tail -n 1 notes.txt']).out).toBe('cherry');
    expect(run(['head -n x notes.txt']).out).toBe("head: invalid number of lines: 'x'");
    expect(run(['head -n 1 notes.txt todo.md']).out).toBe('==> notes.txt <==\napple\n\n==> todo.md <==\n# Todo');
    expect(run(['wc -l notes.txt']).out).toBe('4 notes.txt');
    expect(run(['wc notes.txt']).out).toBe(' 4  5 30 notes.txt');
    expect(run(['cat notes.txt | wc -l']).out).toBe('4');
    expect(run(['wc -l notes.txt todo.md']).out).toBe('4 notes.txt\n2 todo.md\n6 total');
    expect(run(['sort -r notes.txt']).out).toBe('cherry\nbanana\napple pie\napple');
    expect(run(['printf']).out).toContain('command not found');
    const nums = { tree: { dir: { n: { file: '10\n9\n100\n9\n' } } }, cwd: '/' };
    expect(run(['sort -n n'], nums).out).toBe('9\n9\n10\n100');
    expect(run(['sort -n n | uniq -c'], nums).out).toBe('      2 9\n      1 10\n      1 100');
    expect(run(['sort -nu n'], nums).out).toBe('9\n10\n100');
    expect(run(['sort n | uniq -d'], nums).out).toBe('9');
    const csv = { tree: { dir: { c: { file: 'name,age,city\nasha,30,pune\nnodelim\n' } } }, cwd: '/' };
    expect(run(['cut -d , -f 1,3 c'], csv).out).toBe('name,city\nasha,pune\nnodelim');
    expect(run(['cut -d, -f2- c'], csv).out).toBe('age,city\n30,pune\nnodelim');
    expect(run(['cut -c 1-3 c'], csv).out).toBe('nam\nash\nnod');
    expect(run(['cut c'], csv).out).toContain('give either -f');
    const t = run(['echo hi | tee t1.txt | wc -c']);
    expect(t.out).toBe('3');
    expect(file(t.sim, '/home/learner/t1.txt')).toBe('hi\n');
  });

  test('[LABX-UNIT-007] grep: options, patterns, recursion, refusals', () => {
    expect(run(['grep apple notes.txt']).out).toBe('apple\napple pie');
    expect(run(['grep -n apple notes.txt']).out).toBe('1:apple\n3:apple pie');
    expect(run(['grep -c apple notes.txt']).out).toBe('2');
    expect(run(['grep -v apple notes.txt']).out).toBe('banana\ncherry');
    expect(run(['grep -i error logs/a.log']).out).toBe('ERROR one\nerror two');
    expect(run(['grep "^app.*e$" notes.txt']).out).toBe('apple\napple pie');
    expect(run(['grep "an[an]" notes.txt']).out).toBe('banana');
    expect(run(['grep -E "ap+le" notes.txt']).out).toBe('apple\napple pie');
    expect(run(['grep -E "x?cherry" notes.txt']).out).toBe('cherry');
    expect(run(['grep -F "a.p" notes.txt']).ok).toBe(false);                   // fixed text: the dot is a dot, so no line matches
    expect(run(['grep -r ok logs']).out).toBe('logs/a.log:ok\nlogs/b.log:ok');
    expect(run(['cd logs', 'grep -rl ERROR']).out).toBe('a.log');
    expect(run(['grep -l apple notes.txt todo.md']).out).toBe('notes.txt');
    expect(run(['grep apple logs']).out).toBe('grep: logs: Is a directory');
    expect(run(['grep -E "(a|b)" notes.txt']).out).toContain('not available in this lab');
    expect(run(['grep zzz notes.txt'])).toMatchObject({ out: '', ok: false });   // no match: exit 1, so && stops
    expect(run(['grep zzz notes.txt && echo found || echo none']).out).toBe('none');
    expect(run(['cat notes.txt | grep an | sort -r']).out).toBe('banana');
    // a hostile pattern stays fast: the matcher is a state set, not backtracking
    const big = { tree: { dir: { f: { file: `${'a'.repeat(15_000)}\n` } } }, cwd: '/' };
    const t0 = Date.now();
    expect(run([`grep -E "${'a*'.repeat(40)}b" f`], big).ok).toBe(false);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  test('[LABX-UNIT-008] find, wildcards and chmod', () => {
    expect(run(['find . -name "*.log"']).out).toBe('./logs/a.log\n./logs/b.log');
    expect(run(['find logs -type f']).out).toBe('logs/a.log\nlogs/b.log');
    expect(run(['find . -maxdepth 1 -type d']).out).toBe('.\n./logs');
    expect(run(['find / -iname "HOSTS"']).out).toBe('/etc/hosts');
    expect(run(['find . -name x -exec rm {} ;']).out).toContain('not available');
    expect(run(['find nope']).out).toBe("find: 'nope': No such file or directory");
    expect(run(['ls logs/*.log']).out).toBe('logs/a.log\nlogs/b.log');
    expect(run(['echo *.md']).out).toBe('todo.md');
    expect(run(['echo "*.md"']).out).toBe('*.md');                                  // quoted: no wildcard
    expect(run(['echo *.zip']).out).toBe('*.zip');                                  // no match keeps the word
    expect(run(['echo ~/logs/[ab].log']).out).toBe('/home/learner/logs/a.log /home/learner/logs/b.log');
    const r = run(['rm logs/*.log', 'ls logs']);
    expect(r.out).toBe('');
    expect(globMatch('*.t?t', 'notes.txt')).toBe(true);
    expect(globMatch('[!a]*', 'apple')).toBe(false);
    expect(globMatch('*a*a*a*a*a*b', 'a'.repeat(100))).toBe(false);
    const m = run(['chmod 600 notes.txt', 'chmod u+x todo.md', 'chmod -R go-rx logs', 'ls -l']);
    expect(m.sim.fs['/home/learner/notes.txt'].mode).toBe('600');
    expect(m.sim.fs['/home/learner/todo.md'].mode).toBe('744');
    expect(m.sim.fs['/home/learner/logs'].mode).toBe('700');
    expect(m.sim.fs['/home/learner/logs/a.log'].mode).toBe('600');
    expect(m.out).toContain('-rw------- 1 learner learner    30 notes.txt');
    expect(treeOf(m.sim)).toMatchObject({ dir: { home: { dir: { learner: { dir: { 'notes.txt': { mode: '600' } } } } } } });
    expect(applyMode('644', 'a=r', false)).toBe('444');
    expect(applyMode('644', '+x', false)).toBe('755');
    expect(applyMode('600', 'u+X', false)).toBe('600');
    expect(applyMode('755', '0700', true)).toBe('700');
    expect(applyMode('644', 'q+r', false)).toBeNull();
    expect(run(['chmod 9 notes.txt']).out).toBe("chmod: invalid mode: '9'");
    expect(run(['chown root notes.txt'])).toMatchObject({ ok: false });
    expect(run(['chown root notes.txt']).out).toContain('sudo');
  });

  test('[LABX-UNIT-009] the shell: pipes, redirects, < and 2>, && || ;, errors and help', () => {
    expect(run(['sort < notes.txt | head -n 1']).out).toBe('apple');
    const e = run(['cat nope 2> err.txt', 'cat err.txt']);
    expect(e.out).toBe('cat: nope: No such file or directory');
    expect(run(['ls nope 2>/dev/null']).out).toBe('');
    expect(run(['echo a > /dev/null']).out).toBe('');
    expect(run(['mkdir d && cd d && pwd']).out).toBe('/home/learner/d');
    expect(run(['cd nope && pwd']).out).toBe('cd: nope: No such file or directory');
    expect(run(['echo a; echo b']).out).toBe('a\nb');
    expect(run(['sort notes.txt > notes.txt', 'cat notes.txt']).out).toBe('');   // as in bash: > empties the file first
    expect(run(['ls |']).out).toContain('syntax error');
    expect(run(['| ls']).out).toContain('syntax error');
    expect(run(['echo >']).out).toContain('syntax error');
    expect(run(['sleep 5 &']).out).toContain('background');
    expect(run(['echo $(ls)']).out).toContain('not available');
    expect(run(['nano notes.txt']).out).toContain('echo "text" > file');
    expect(run(['foo']).out).toBe('foo: command not found. Type help to see what you can use.');
    expect(run(['help']).out).toBe(HELP);
    expect(run(['grep --help']).out).toContain('grep [-i]');
    expect(run(['man ls']).out).toContain('list a folder');
    expect(run(['whoami']).out).toBe('learner');
    expect(run(['x'.repeat(301)]).out).toContain('command too long');
    expect(run(['   ']).out).toBe('');
  });

  test('[LABX-UNIT-010] limits: names, depth, entries, text; a refused command changes nothing', () => {
    const deep = run(['mkdir -p a/b/c/d/e/f/g/h/i']);
    expect(deep.out).toContain('at most 10 deep');
    expect(kind(deep.sim, '/home/learner/a')).toBeNull();
    const many = Array.from({ length: 500 }, (_, i) => `f${i}`).join(' ');
    const lots = run([`touch ${many.slice(0, 290)}`]);
    expect(lots.ok).toBe(true);
    const full: LinuxStarter = { tree: { dir: Object.fromEntries(Array.from({ length: 499 }, (_, i) => [`f${i}`, { file: '' }])) }, cwd: '/' };
    expect(run(['touch x'], full).out).toContain('at most 500 files and folders');
    const big: LinuxStarter = { tree: { dir: { f: { file: 'x'.repeat(19_999) } } }, cwd: '/' };
    expect(run(['echo more >> f'], big).out).toContain('at most 20000 characters');
    expect(run(['cat f f f f f f f f f f f > g'], { tree: { dir: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`f${i}`, { file: 'x'.repeat(19_000) }])) }, cwd: '/' }).ok).toBe(false);
    const before = startLinux(START);
    const r = runLinux(before, 'rm -r logs');
    expect(before.fs['/home/learner/logs']).toBeDefined();                     // the old state is never changed in place
    expect(r.sim.fs['/home/learner/logs']).toBeUndefined();
  });

  test('[LABX-UNIT-011] replay is deterministic and capped; the result passes the L1 validator', () => {
    const cmds = ['mkdir -p projects/site', 'echo "<h1>Hi</h1>" > projects/site/index.html', 'chmod 600 projects/site/index.html', 'cd projects', 'clear', 'cp -r site site2'];
    const a = replayLinux(START, cmds), b = replayLinux(START, cmds);
    expect(a.tree).toEqual(b.tree);
    expect(a.sim.cwd).toBe('/home/learner/projects');
    expect(a.outputs).toHaveLength(cmds.length);
    expect(lookup(a.tree, '/home/learner/projects/site2/index.html')).toEqual({ file: '<h1>Hi</h1>\n', mode: '600' });
    const starterCheck = challengeShape('linux').starter as (v: unknown) => { ok: boolean };
    expect(starterCheck({ tree: a.tree, cwd: a.sim.cwd }).ok).toBe(true);
    const long = replayLinux(START, Array.from({ length: MAX_LOG + 50 }, (_, i) => `touch f${i}`));
    expect(Object.keys(long.sim.fs).filter((k) => /\/f\d+$/.test(k))).toHaveLength(MAX_LOG);
  });

  test('[LABX-UNIT-012] the file panel lists folders and files in order with their depth', () => {
    const t = listTree(startLinux({ tree: { dir: { b: { dir: { z: { file: '' } } }, a: { file: '' } } }, cwd: '/' }));
    expect(t).toEqual([
      { path: '/a', name: 'a', depth: 0, dir: false },
      { path: '/b', name: 'b', depth: 0, dir: true },
      { path: '/b/z', name: 'z', depth: 1, dir: false },
    ]);
  });

  test('[LABX-UNIT-013] a linux challenge refuses a starting folder that is not a folder in the tree', () => {
    const tree: FsNode = { dir: { home: { dir: { learner: { dir: {} } } }, f: { file: '' } } };
    expect(challengeProblems('linux', { starter: { tree, cwd: '/home/learner' } })).toEqual({});
    expect(challengeProblems('linux', { starter: { tree, cwd: '/home/nobody' } }).starter).toContain('starting folder');
    expect(challengeProblems('linux', { starter: { tree, cwd: '/f' } }).starter).toContain('starting folder');
  });
});
