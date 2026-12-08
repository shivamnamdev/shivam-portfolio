import { test, expect } from '@playwright/test';
import { DEMO_ERROR_STATEMENT, MAX_DEMO_ERRORS, WORKSHEET_NOTE, commentOutStatement, dropDemoErrors, pythonChallenge, readErrorLines, withErrorLines, type SolutionRun } from '../../lib/labs/importLabs';
import { runSolutionOnce } from '../../lib/labs/importRun';
import { runPythonChecks } from '../../lib/labs/runPython';
import type { PythonCheck, PythonSolution } from '../../lib/labs/types';

// open-labs.md section 23: worksheet solutions that show an error on purpose ("try removing the quotes") are imported with that statement
// commented out, so the solution passes its own test; an input() solution (EOFError) still needs tests by hand.
const SRC = { course: 'python-basics', title: 'Day 01', kind: 'python' as const, slug: 'python-basics-day-01', order: 0, notes: [] };

test.describe('Import: deliberate errors in worksheet solutions @unit', () => {
  test('[LABI-UNIT-024] the run marker gives the statement that raised and is taken out of the output', () => {
    expect(readErrorLines('a\nb\n@@LAB-ERROR-LINES 7 9@@\n')).toEqual({ output: 'a\nb', range: { start: 7, end: 9 } });
    expect(readErrorLines('a\n@@LAB-ERROR-LINES None None@@\n')).toEqual({ output: 'a', range: null });
    expect(readErrorLines('a\n@@LAB-ERROR-LINES 5 2@@')).toEqual({ output: 'a', range: null });          // end before start
    expect(readErrorLines('plain output\n')).toEqual({ output: 'plain output\n', range: null });
    const tricky = 'print("a \\"quoted\\" \\\\ back")\nprint(\'\'\'x\'\'\')';
    const wrapped = withErrorLines(tricky);
    expect(wrapped).toContain(Buffer.from(tricky, 'utf8').toString('base64'));                          // the source travels as base64
    expect(wrapped).not.toContain('quoted');
  });

  test('[LABI-UNIT-025] the statement is commented out with a note: one line, a block, inside a block; a range outside the code is refused', () => {
    expect(commentOutStatement('print(1)\nprint(Shivam)\nprint(2)', { start: 2, end: 2 }, "NameError: name 'Shivam' is not defined"))
      .toBe("print(1)\n# Left out of the graded answer by the import: this shows an error on purpose (NameError: name 'Shivam' is not defined). Try it with Run.\n# print(Shivam)\nprint(2)");
    expect(commentOutStatement('for i in range(3):\n    print(i)\n\n    x = 1/0\nprint("end")', { start: 1, end: 4 }, 'ZeroDivisionError: division by zero'))
      .toBe('# Left out of the graded answer by the import: this shows an error on purpose (ZeroDivisionError: division by zero). Try it with Run.\n# for i in range(3):\n#     print(i)\n\n#     x = 1/0\nprint("end")');
    expect(commentOutStatement('if True:\n    print(x)', { start: 2, end: 2 }, 'NameError')).toBe('if True:\n    # Left out of the graded answer by the import: this shows an error on purpose (NameError). Try it with Run.\n    # print(x)');
    expect(commentOutStatement('a\nb', { start: 2, end: 3 }, 'E')).toBeNull();
    expect(commentOutStatement('a\nb', { start: 0, end: 1 }, 'E')).toBeNull();
  });

  test('[LABI-UNIT-026] errors are dropped one at a time, at most 3, and kept only when the solution then passes; input(), a missing module, no line or a bad range leave the code as it was', async () => {
    const fake = (answers: SolutionRun[]) => { const seen: string[] = []; return { seen, run: async (c: string) => { seen.push(c); return answers[seen.length - 1]; } }; };
    const code = 'a\nb\nc\nd\ne';
    const two = fake([{ output: '', failed: 'NameError: x', range: { start: 2, end: 2 } }, { output: '', failed: 'TypeError: y', range: { start: 4, end: 4 } }, { output: 'ok' }]);
    const r = await dropDemoErrors(code, two.run);
    expect(r.dropped).toEqual([{ start: 2, end: 2, error: 'NameError: x' }, { start: 4, end: 4, error: 'TypeError: y' }]);
    expect(r.run).toEqual({ output: 'ok' });
    expect(two.seen).toHaveLength(3);
    expect(r.code.split('\n').filter((l) => l.startsWith('# Left out'))).toHaveLength(2);

    const input = await dropDemoErrors(code, fake([{ output: 'Enter', failed: 'EOFError: EOF when reading a line', range: { start: 1, end: 1 } }]).run);
    expect(input).toMatchObject({ code, dropped: [], run: { failed: 'EOFError: EOF when reading a line' } });
    expect((await dropDemoErrors(code, fake([{ output: '', failed: 'it ran longer than 20 seconds' }]).run)).dropped).toEqual([]);
    expect((await dropDemoErrors(code, fake([{ output: '', failed: 'NameError', range: { start: 9, end: 9 } }]).run)).code).toBe(code);

    // Lines are only left out when that makes the solution pass; otherwise the original code is imported untouched ("needs tests").
    const always = fake(Array.from({ length: 9 }, (_, i) => ({ output: '', failed: `NameError: n${i}`, range: { start: 1, end: 1 } })));
    const capped = await dropDemoErrors('a\nb\nc\nd\ne\nf\ng\nh', always.run);
    expect(always.seen).toHaveLength(MAX_DEMO_ERRORS + 1);
    expect(capped).toEqual({ code: 'a\nb\nc\nd\ne\nf\ng\nh', run: { output: '', failed: 'NameError: n0', range: { start: 1, end: 1 } }, dropped: [] });
    const thenInput = await dropDemoErrors(code, fake([{ output: '', failed: 'NameError: x', range: { start: 2, end: 2 } }, { output: '', failed: 'EOFError: EOF', range: { start: 3, end: 3 } }]).run);
    expect(thenInput).toEqual({ code, run: { output: '', failed: 'NameError: x', range: { start: 2, end: 2 } }, dropped: [] });
    for (const failed of ["ModuleNotFoundError: No module named 'file1'", 'ImportError: cannot import name x']) {
      const two = fake([{ output: '', failed, range: { start: 2, end: 2 } }, { output: 'ok' }]);
      expect(await dropDemoErrors(code, two.run)).toMatchObject({ code, dropped: [] });
      expect(two.seen).toHaveLength(1);
    }
  });

  test('[LABI-UNIT-027] a challenge with dropped errors says so in its notes and tells learners in the statement', () => {
    const r = pythonChallenge(SRC, { statement: 'Q1. Print your name.', solution: 'print(1)' }, { output: '1' }, [{ start: 23, end: 23, error: "NameError: name 'Shivam' is not defined" }, { start: 30, end: 32, error: 'TypeError: bad' }]);
    expect(r.notes).toEqual([
      "a deliberate error was left out of the graded answer: line 23 (NameError: name 'Shivam' is not defined); check the solution and the statement",
      'a deliberate error was left out of the graded answer: lines 30 to 32 (TypeError: bad); check the solution and the statement',
      WORKSHEET_NOTE,
    ]);
    expect(r.body.statementMd).toBe(`Q1. Print your name.\n\n${DEMO_ERROR_STATEMENT}`);
    expect(pythonChallenge(SRC, { statement: 'Q1.', solution: 'print(1)' }, { output: '1' }).body.statementMd).toBe('Q1.');
  });

  test('[LABI-UNIT-028] in the real sandbox a Day 01 style worksheet loses its demo errors, keeps the rest, and its solution passes its own test; input(), a second file and pasted sums are left as they were', async () => {
    test.setTimeout(120_000);
    const worksheet = [
      'print("Shivam Namdev")',
      'print("Your College Name")',
      'age = 30',
      'print("Shivam Namdev", age)',
      '# Q6: remove the quotes and see the error',
      'print(Shivam)',
      'for word in ["a", "b"]:',
      '    print(word)',
      '    print(10 / 0)',
      'print("Shivam Namdev is", age, "years old")',
    ].join('\n');
    const r = await dropDemoErrors(worksheet, runSolutionOnce);
    expect(r.dropped.map((d) => [d.start, d.error])).toEqual([[6, "NameError: name 'Shivam' is not defined"], [8, 'ZeroDivisionError: division by zero']]);
    expect(r.run.failed).toBeUndefined();
    expect(r.run.output.trim()).toBe('Shivam Namdev\nYour College Name\nShivam Namdev 30\nShivam Namdev is 30 years old');
    expect(r.code).toContain('# print(Shivam)');
    expect(r.code).toContain('# for word in ["a", "b"]:');                             // the whole loop statement, so the file stays valid

    const challenge = pythonChallenge(SRC, { statement: 'Worksheet', solution: r.code }, r.run, r.dropped);
    const graded = await runPythonChecks((challenge.body.solution as PythonSolution).code, challenge.body.checks as PythonCheck[]);
    expect(graded).toMatchObject({ status: 'ok', results: [{ pass: true }] });       // Publish's own check would accept it

    const reads = await dropDemoErrors('name = input("Name? ")\nprint("Hi", name)', runSolutionOnce);
    expect(reads.dropped).toEqual([]);
    expect(reads.run.failed).toMatch(/^EOFError/);                                    // input() is not a demo error: tests with input are needed
    const twoFiles = 'print("start")\nimport file1\nprint(file1.x)';                // a worksheet that needs a second file: not a demo
    expect(await dropDemoErrors(twoFiles, runSolutionOnce)).toMatchObject({ code: twoFiles, dropped: [], run: { failed: expect.stringMatching(/^ModuleNotFoundError/) } });
    const prose = 'b * c = 3 * 2 = 6\na // b = 8 // 3 = 2\nx % y = 10 % 4 = 2\n2 * 2 = 4\nprint("never")';  // worked sums pasted as code (Day 02)
    expect(await dropDemoErrors(prose, runSolutionOnce)).toMatchObject({ code: prose, dropped: [], run: { failed: expect.stringMatching(/^SyntaxError/) } });
    const syntax = await dropDemoErrors('print("ok")\nprint("unclosed)\nprint("after")', runSolutionOnce);
    expect(syntax.run).toMatchObject({ output: 'ok\nafter\n' });
    expect(syntax.dropped[0]).toMatchObject({ start: 2, error: expect.stringMatching(/^SyntaxError/) });
  });
});
