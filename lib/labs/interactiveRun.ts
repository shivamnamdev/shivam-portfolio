// lib/labs/interactiveRun.ts
// "Run" for a Python lab (docs/architecture/labs-run-with-input.md): the learner's program, with a pop-up for every input().
// The browser worker cannot stop in the middle of input() to wait for a person, so the program is run again from the start with the
// answers given so far; when it asks for one more, the page asks and the loop goes round. Programs have no outside effects, so the
// output is the same each time. Pure: the worker and the pop-up are passed in, so it is tested in tests/unit/labs-interactive-run.spec.ts.

// One pass of the program in the worker. `need` is the prompt of the input() that had no answer yet (the output stops there).
export type ProgramRun =
  | { status: "ok"; output: string; need: string | null; error: string | null }
  | { status: "timeout" }
  | { status: "error"; message: string };

export type Interactive = { output: string; error: string | null; note: string | null };

export const MAX_INPUTS = 100;
export const RUN_TIMEOUT_NOTE = "Your program ran for too long (20 seconds). Check for an endless loop.";

export async function interactiveRun(
  runOnce: (answers: string[]) => Promise<ProgramRun>,
  // Asks for one input; null when the learner cancels. `output` is what the program printed so far (its last line is the prompt text).
  ask: (prompt: string, output: string) => string | null | Promise<string | null>,
  show?: (output: string) => void,
): Promise<Interactive> {
  const answers: string[] = [];
  let output = "";
  for (;;) {
    const r = await runOnce(answers);
    if (r.status === "timeout") return { output, error: null, note: RUN_TIMEOUT_NOTE };
    if (r.status === "error") return { output, error: null, note: r.message };
    output = r.output;
    if (r.need === null) return { output, error: r.error, note: null };
    if (answers.length >= MAX_INPUTS) return { output, error: null, note: `Your program asked for more than ${MAX_INPUTS} inputs, so it was stopped.` };
    show?.(output);
    const answer = await ask(r.need, output);
    if (answer === null) return { output, error: null, note: "Stopped: no input was given." };
    answers.push(answer);
  }
}
