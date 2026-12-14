# Labs: files for Python labs (Blueprint, APPROVED)

Status: **approved 2026-12-14 by the owner**: slices F1 and F2, starting files visible to learners, per-check files included. F3 stays deferred. Raised the same day by the owner's question "does this lab have a mechanism to handle multiple files for file handling?" (answer then: no). Jira: SCP-152. Decision 4 (which labs get files first) is still open: no production content is changed by this work.

## 1. Today (read from the code, 2026-12-14)
- A Python lab is one file: `PythonStarter = { code, stdinSample? }` (`lib/labs/types.ts`). The editor shows `main.py` only; Run, Test samples and Submit execute that one string.
- The working folder starts empty for every Run pass and every graded check (SCP-151), so a program can only read files it wrote itself. All 18 file-handling labs today are written that way (write, then read back). None can say "read `students.txt`" or "append to the existing `log.txt`".
- Checks judge printed output (`stdout`), a function's value (`call`) or the code's structure (`code`). Nothing can judge a file the program left behind.
- A submission is stored as one text (`lab_attempts.submitted`, max 65,536 characters). The course lab (`app/learning/[slug]/page.tsx`) does have "Add file" and several files, but labs do not share that code.

## 2. North Star
An author can give a Python lab **starting files** (data the program reads) and, optionally, **judge a file the program writes**. A learner sees those files, runs the program against them, and gets the same result in Run, Test samples and Submit.

## 3. Scope: three slices, each shippable alone
| Slice | What the learner gets | What the author gets |
|---|---|---|
| **F1 Starting files** | Extra read-only files in the lab (for example `students.txt`), visible next to `main.py`, present in the working folder on every Run pass and every check | A "Files" section in the challenge editor: add, rename, remove, fill a file |
| **F2 File checks** | "Your program must write `report.txt` containing …" is graded | A new check kind `file`: path, expected text, compare mode (`trim` or `pattern`, as for output) |
| **F3 Editable files** (only if the owner wants it) | Tabs: the learner can add and edit more `.py` files and `import` them | Starter and solution may hold several files |

Recommendation: build **F1 and F2 now** (they fix the real gap and need no change to what a submission is). Leave **F3** until a lab genuinely needs `import` of a learner file; it changes the submission format and the editor, the costly part.

## 4. Data shapes (define first, then code)
```ts
// lib/labs/types.ts
export type PythonStarter = { code: string; stdinSample?: string; files?: Record<string, string> };   // F1: name -> text

export type FileCheck = {                                       // F2
  id: string; name: string; visibility: "sample" | "hidden";
  kind: "file"; stdin?: string;                                  // the program runs once with this input, then the file is read
  path: string; expected: string; compare?: "exact" | "trim" | "pattern";
  files?: Record<string, string>;                                // optional: files for this check only, replacing the starter's with the same name
};
export type PythonCheck = StdoutCheck | CallCheck | CodeCheck | FileCheck;
```
- `stdout` and `call` checks also accept the optional per-check `files` (a hidden test with different data is the normal way to stop learners hard-coding the answer).
- **File names:** flat only, `[A-Za-z0-9_.-]{1,40}`, no `/`, not `main.py`, no leading dot. No folders in v1, so no path traversal and nothing to unzip.
- **Limits** (added to `LIMITS`): `files: 5` per lab, `fileText: 20,000` each (already exists), `filesTotal: 50,000` per lab or check.
- **Content:** UTF-8 text only. Binary files are out of scope.
- Backwards compatible: every field is optional; existing labs parse and behave as before.

## 5. How it works
- **One helper, two runtimes.** The existing `_clean()` (SCP-151) is followed by `_seed(files)`, which writes the files into the working folder. It lives in the worker (`public/labs/py-run-worker.js`, Run) and the grader (`lib/labs/pythonGrader.ts`, Test samples, Submit, admin Verify). Files travel as base64 with the check data, the same way the grader already carries author text, so author text can never become code.
- **Run pass:** `_clean()`, then `_seed(starter.files)`, then the program. A program that overwrites `students.txt` changes only its own pass; the next Run starts from the author's file again. The learner's files never persist between Runs.
- **Per check:** `_clean()`, `_seed(check.files ?? starter.files)`, run, and for a `file` check read `path` from the working folder afterwards (missing file = fail with the message "`report.txt` was not created"; the actual shown is cut at the existing `MAX_ACTUAL`).
- **Hidden checks** keep their hidden data: the learner view already strips hidden expected values; it must also strip hidden checks' `files` (unit-tested like LAB-UNIT-014). Starter files are shown to learners, so authors must not put an answer in them.
- **Learner screen (F1):** a "Files" strip above the editor lists `main.py` and the extra files; clicking a file shows its text read-only in the same editor area, with a note "available to your program in the working folder". Phone: same strip, inside the Code tab. No extra file can be edited or deleted.
- **Admin editor (F1, F2):** a Files section (name, text area, size counter, remove) and, in the test editor, a `file` check form. Verify and the publish check run the author's solution with the same seeded files, so a wrong starter file shows as a failing publish check (existing behaviour, SCP-142).
- **Import:** `POST /import/labs` is not changed. Existing course labs stay single-file. An author adds files in the editor afterwards.
- **No SQL, no new package.** Files live inside the `lab_challenge` document in `content_docs`. The submission stays the learner's `main.py` text, so `lab_attempts` is untouched in F1 and F2.

## 6. Edge cases
- Program deletes or renames a seeded file: allowed, only its own pass sees it.
- Program writes more than 5 files or large files: the in-memory file system is cleaned each time; the existing 20 s time limit and the output cut apply. A write limit is not added in v1 (memory of one worker, discarded after the run).
- `open("data.txt")` when the author named it differently: normal `FileNotFoundError` in the output.
- A program that reads `__file__` or lists the folder sees only `main.py`-less seeded files plus its own writes; `main.py` is not written to disk today and stays that way.
- Windows-style or absolute paths in the program: not supported, same as today.
- `input()` and files together: works, because each replay pass starts with a clean, seeded folder (this is exactly the SCP-151 guarantee).

## 7. Tests (ship with the code)
- Unit, real sandbox (`runPythonChecks`): seeded file is readable in every check; a check that overwrites it does not affect the next check; per-check `files` replace the starter's; `file` check pass, wrong content, missing file, `pattern` compare; hidden check `files` and expected never reach the learner view; name and size validation refuses `/x`, `..`, `main.py`, six files, 51,000 characters.
- Schema: old documents without `files` parse unchanged.
- UI (Chromium and WebKit): a lab with a seeded file shows the Files strip; Run reads the file; a second Run reads the original again after the program overwrote it; phone layout; admin editor adds and removes a file and verifies.
- Regression: the solutions of all 258 published labs give identical results before and after (the harness used for SCP-151).
- Docs: this file, `docs/architecture/open-labs.md` data shapes, `docs/testing/CHANGELOG.md`, CONSTITUTION maintenance log.

## 8. Not done in this Blueprint
- Folders, binary files, CSV or JSON helpers, uploads by the learner.
- Learner-editable extra files and `import` of them (slice F3, needs its own Blueprint section on the submission format: `submitted` would hold several files, `lab_attempts` limit 65,536 characters stays, and "my submissions" would show tabs).
- Git and Linux labs: they already have their own file trees (`GitRepoState.files`, `LinuxStarter.tree`).

## 9. Decisions (owner, 2026-12-14)
Answered 1 to 3 as recommended: F1 and F2 now, F3 later; seeded files visible; per-check `files` in F1. Decision 4 (the first labs to use it) is open and needs the owner's OK for any production change.

Original questions:
1. **Slices:** F1 and F2 now, F3 later? (recommended) Or F1 only first?
2. **Seeded files visible to the learner?** Recommended yes (they must know the file exists and what it holds). A "hidden file" option can be added later for hidden tests only; per-check `files` already covers hidden data.
3. **Per-check `files`** (different data in hidden tests): include in F1 (recommended) or later?
4. **First labs to use it:** which of the 18 file-handling labs (or new ones) should get seeded files, so the feature is proven on real content before being offered more widely? Content changes on production only with your explicit OK.

## 10. As built (SCP-152)
- `lib/labs/files.ts` (names, limits, `starterFiles`, `filesForCheck`), `FileMap` and `FileCheck` in `lib/labs/types.ts`, validators in `lib/labs/schema.ts`.
- `_seed(files)` after `_clean()` in the grader (`lib/labs/pythonGrader.ts`, `buildPythonGrader(checks, nonce, files)`) and in the Run worker (`public/labs/py-run-worker.js`, message field `files`). Callers pass the lab's starter files: submit route, admin verify, browser Test samples and Run, admin "fill expected".
- A `file` check whose file is missing fails and is flagged as an error (`actual` says `[name was not created]`), so "fill expected from my solution" does not copy that text. Open file handles of the program are flushed before the file is read.
- Learner: a Files strip above the editor (`aria-label="Files"`), the file shown read only in place of the editor. Admin: `components/admin/labs/FilesEditor.tsx`, a "Files for this test only" box on output, function and file tests, and a "File written" test form.
- Tests: LABFILES-UNIT-010..018, LABFILES-UI-001..004, ADMUI-LAB-FILES-001..002. The solutions of all 258 published labs still pass every check, and give the same results as before SCP-151.

## 11. Slices of work (original plan)
1. Types, schema, limits, `_seed` in worker and grader, unit tests (F1 engine).
2. Learner Files strip and admin Files section, UI tests, screenshots for your review.
3. `file` check kind in grader, admin test form, learner result display, tests.
4. Docs and the 258-lab regression run; PR per slice, Jira comment on each PR.
