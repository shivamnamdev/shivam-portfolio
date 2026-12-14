# Labs: Run asks for input() in a pop-up (SCP-150)

Owner request, 2026-12-12: in a Python lab, `input()` must ask in a pop-up, as in the course lab. Decision (owner): **Run starts the learner's program with pop-ups**; the sample tests move to a **Test samples** button; Submit is unchanged.

## 1. Behaviour
- **Run** (Python labs only): the program runs on its own. Each `input()` opens a pop-up (`window.prompt`) showing the prompt text (or "Input:" when it has none). The **Output** panel in the Console shows the whole conversation, like a terminal: prompt text, the typed answer, then what the program prints.
- Cancel on a pop-up stops the program there; the output so far stays and the note "Stopped: no input was given." shows.
- An error in the program shows its message and line (Python's own, without the page's frames) under the output.
- **Test samples** is the old Run: the sample tests on their own input, results as before (region "Test samples"). Run and Test samples clear each other's panel; Submit's result stays.
- Git and Linux labs are unchanged: their Run still checks the samples.
- Ctrl or Cmd+Enter is Run; with Shift it is Submit.

## 2. How (no new package, no SQL)
- The worker (`public/labs/py-run-worker.js`, Pyodide) cannot stop inside `input()` to wait for a person. So a pass of the program is run with the answers given so far, `input()` returning them in order. The first `input()` without an answer raises a stop (a `BaseException`) and the worker answers `{ output, need: <prompt> }`. The page asks, then runs the program again from the start with one more answer, until it finishes, is cancelled or fails (`lib/labs/interactiveRun.ts`, tested in `tests/unit/labs-interactive-run.spec.ts`).
- The output is the same on every pass because the working folder is emptied before each pass (SCP-151): a file written before an `input()` is written once, not once per pass, and a second Run starts with no files. The graded runs (Test samples, Submit) also empty it before each check, so one test never sees another test's files. The time limit (20 s) counts per pass, so time spent at a pop-up is not counted.
- A bare `except:` that swallows the stop does not hide it: the worker still reports `need`.
- Limits: 100 inputs a run; the output is cut at 20,000 characters.
- Worker message: `{ id, mode: "run", code, answers: string[] }` -> `{ id, output, need: string | null, programError: string | null }`. The grading message is unchanged.

## 3. Not done
- A custom in-page input dialog (the browser pop-up is the same as the course lab).
- Reading from files or the network in Run.
