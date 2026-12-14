import { test, expect } from '@playwright/test';
import { runPythonChecks } from '../../lib/labs/runPython';
import type { PythonCheck } from '../../lib/labs/types';

const stdout = (id: string, expected: string): PythonCheck => ({ id, name: id, visibility: 'sample', kind: 'stdout', expected, compare: 'trim' });
const APPEND = 'f = open("log.txt", "a")\nf.write("x\\n")\nf.close()\nprint(repr(open("log.txt").read()))';

test.describe('Labs checks start with an empty working folder (SCP-151)', () => {
  test('[LABFILES-UNIT-001] two checks that append to the same file both see one line', async () => {
    const r = await runPythonChecks(APPEND, [stdout('a', "'x\\n'"), stdout('b', "'x\\n'"), stdout('c', "'x\\n'")]);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.results.map((x) => x.pass)).toEqual([true, true, true]);
  });

  test('[LABFILES-UNIT-002] a file in a folder is also gone for the next check, and a program that only reads a missing file fails', async () => {
    const code = 'import os\nprint(os.path.exists("d/n.txt"))\nos.makedirs("d", exist_ok=True)\nopen("d/n.txt","w").write("1")';
    const r = await runPythonChecks(code, [stdout('a', 'False'), stdout('b', 'False')]);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.results.map((x) => x.pass)).toEqual([true, true]);
    const missing = await runPythonChecks('print(open("none.txt").read())', [stdout('a', 'x')]);
    expect(missing.status).toBe('ok');
    if (missing.status === 'ok') expect(missing.results[0].pass).toBe(false);
  });
});
