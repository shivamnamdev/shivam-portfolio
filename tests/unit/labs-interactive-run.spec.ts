import { test, expect } from '@playwright/test';
import { interactiveRun, MAX_INPUTS, RUN_TIMEOUT_NOTE, type ProgramRun } from '../../lib/labs/interactiveRun';

// A fake worker for a program that reads `prompts` in order: it answers from the answers given and stops at the first one without an answer.
const program = (prompts: string[], finish = 'done', error: string | null = null) => async (answers: string[]): Promise<ProgramRun> => {
  const lines = prompts.slice(0, answers.length).map((p, i) => `${p}${answers[i]}\n`).join('');
  if (answers.length < prompts.length) return { status: 'ok', output: lines + prompts[answers.length], need: prompts[answers.length], error: null };
  return { status: 'ok', output: lines + finish + '\n', need: null, error };
};

test.describe('Lab Run with input, the loop @unit', () => {
  test('[LABRUN-UNIT-001] a program with no input runs once and nobody is asked', async () => {
    let asked = 0, runs = 0;
    const r = await interactiveRun(async () => { runs++; return { status: 'ok', output: 'hi\n', need: null, error: null }; }, () => { asked++; return 'x'; });
    expect(r).toEqual({ output: 'hi\n', error: null, note: null });
    expect([asked, runs]).toEqual([0, 1]);
  });

  test('[LABRUN-UNIT-002] each input() is asked in order with its prompt text; every pass gets the answers so far; the output is the last pass', async () => {
    const seen: string[][] = [];
    const run = program(['Name: ', 'Age: ']);
    const asks: string[] = [];
    const shown: string[] = [];
    const r = await interactiveRun(async (a) => { seen.push([...a]); return run(a); }, (p) => { asks.push(p); return asks.length === 1 ? 'Ann' : '30'; }, (o) => shown.push(o));
    expect(asks).toEqual(['Name: ', 'Age: ']);
    expect(seen).toEqual([[], ['Ann'], ['Ann', '30']]);
    expect(r).toEqual({ output: 'Name: Ann\nAge: 30\ndone\n', error: null, note: null });
    expect(shown).toEqual(['Name: ', 'Name: Ann\nAge: ']);                       // what the learner sees while a pop-up is open
  });

  test('[LABRUN-UNIT-003] an answer may be empty or hold spaces and is passed on as typed', async () => {
    const r = await interactiveRun(program(['A: ', 'B: ']), (p) => (p === 'A: ' ? '' : '  x '));
    expect(r.output).toBe('A: \nB:   x \ndone\n');
  });

  test('[LABRUN-UNIT-004] cancelling stops the run, keeps the output so far and says so', async () => {
    const r = await interactiveRun(program(['Name: ', 'Age: ']), (p) => (p === 'Name: ' ? 'Ann' : null));
    expect(r).toEqual({ output: 'Name: Ann\nAge: ', error: null, note: 'Stopped: no input was given.' });
  });

  test('[LABRUN-UNIT-005] a program error is kept with the output; the answers are still shown', async () => {
    const r = await interactiveRun(program(['N: '], 'x', 'ValueError: bad'), () => 'abc');
    expect(r).toEqual({ output: 'N: abc\nx\n', error: 'ValueError: bad', note: null });
  });

  test('[LABRUN-UNIT-006] a worker timeout or failure ends the run with a plain note and keeps the output of the last pass', async () => {
    let n = 0;
    const slow = async (): Promise<ProgramRun> => (n++ === 0 ? { status: 'ok', output: 'N: ', need: 'N: ', error: null } : { status: 'timeout' });
    expect(await interactiveRun(slow, () => 'a')).toEqual({ output: 'N: ', error: null, note: RUN_TIMEOUT_NOTE });
    expect(await interactiveRun(async () => ({ status: 'error', message: 'Python could not start' }), () => 'a')).toEqual({ output: '', error: null, note: 'Python could not start' });
  });

  test('[LABRUN-UNIT-007] a program that never stops asking is ended after the input limit', async () => {
    let asked = 0;
    const r = await interactiveRun(async (a) => ({ status: 'ok', output: 'q', need: 'q', error: null, ...(a.length < 0 ? {} : {}) }), () => { asked++; return 'x'; });
    expect(asked).toBe(MAX_INPUTS);
    expect(r.note).toBe(`Your program asked for more than ${MAX_INPUTS} inputs, so it was stopped.`);
  });
});
