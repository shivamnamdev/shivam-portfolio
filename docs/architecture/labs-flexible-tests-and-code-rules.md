# Labs: tests that accept the learner's own values, and rules about the code (SCP-142)

**Status: APPROVED 2026-12-10** ("approve the plan with your recommendations").

## 1. Problem
- An imported lesson has one test with a fixed expected output, so a learner who prints their own name fails.
- Python output is the only thing judged: printing the answer passes a lesson about loops or functions.

## 2. Already there
Up to 30 tests a challenge, each with its own input, sample or hidden, and "call" tests that run the learner's function.

## 3. Decisions
1. A failed code rule blocks the points: the submission scores 0, whatever the other tests say.
2. Learners see the rules before they submit.
3. Lessons before `input()` use placeholders; later lessons read values with `input()` and have hidden cases.
4. No AI grading: the same code must always give the same result.

## 4. Slices
1. **Placeholders** (`compare: "pattern"`), built first.
2. **Code rules:** a new Python check kind read from the code's structure (`ast`): must use a loop, define a function, use recursion, not call a built-in, and so on. Its payload is written here before it is built.
3. **Authoring and content:** "Fill expected output from my solution", then the nine draft lessons and Day 01 rewritten with inputs, hidden cases and rules.

No SQL, no new package.

## 5. Slice 1: pattern compare
`{ "kind": "stdout", "compare": "pattern", "expected": "{name} {age:int}\n{name} is {age:int} years old" }`

| Written | Accepts |
|---|---|
| `{name}` or `{name:text}` | any text on one line, not starting or ending with a space |
| `{age:int}` | a whole number, optionally signed |
| `{price:number}` | a whole or decimal number |
| `{any}` | any text on one line; each `{any}` may differ |
| `{{` `}}` | a real `{` or `}` |

- A name written twice must have the same value both times. The type is the one given where the name first appears.
- Everything else must match exactly, ignoring spaces at line ends and blank lines at the start and end (the `trim` rule).
- Saving is refused for: an unknown type, a lone brace, two placeholders with nothing between them, one name with two types, more than 20 placeholders.
- A printed line longer than 500 characters fails a pattern test (it bounds the matching time).
- One function (`lib/labs/outputPattern.ts`) builds the regular expression for both the TypeScript judge and the Python grader (browser Run and server Submit), so they cannot disagree.
- The learner sees the pattern as the expected output with a line saying that any value is accepted in the braces.

## 6. Slice 2: code rules
A Python-only check kind: `{ "kind": "code", "visibility": "sample", "name": "Use a loop", "rule": { "type": "uses", "construct": "loop" } }`

| `rule.type` | Fields | Passes when |
|---|---|---|
| `uses`, `avoids` | `construct`: `for`, `while`, `loop` (for or while), `if`, `def`, `class`, `try`, `comprehension`, `f-string`, `recursion` | the code has (or does not have) it |
| `defines-function` | `name`, optional `params` (0 to 10) | a `def` of that name exists, with that many parameters |
| `calls` | `name` | something named so is called (`sum(x)` or `x.sort()`) |
| `never-calls` | `name` | it is not called, and the built-in is not taken under another name; a learner's own function of that name is allowed |
| `never-imports` | `module` | the module is not imported |
| `prints-variable` | none | at least one `print` shows a variable, not only typed-in values |

- Judged from the code's structure (`ast`) in the same grader for Run and Submit, not from what it does when it runs. Code that does not parse fails.
- A code rule is always a sample (learners see it before they submit), and a challenge needs at least one output or function test beside it.
- A failed rule: the result says what is missing, and the submission scores 0 points. Passed and total still count every test.
- Limit: the rule sees that a construct is there, not that it does the work (a loop that is never used still counts).

## 7. Slice 3: input prompts, and fill expected output from the solution
The text inside `input("...")` is not part of the judged output (Run and Submit), so a learner may word a prompt as they like or leave it out. Anything printed with `print()` is still compared. An expected output written with prompt text in it must be refilled.

A button under the tests of a Python challenge ("Fill expected output from my solution").
- Runs the solution in the admin's browser (the learners' Run worker) against the output and function tests, and copies what it printed or returned into "expected".
- A test is left as it was, with the reason shown, when: it uses a pattern; the solution stopped with an error (the grader now reports `error: true`); or the output is 2,000 characters or more (the report cuts it).
- Nothing is saved: the author reads the values and saves.

The lesson rewrites are content, reviewed by the owner and then written through the admin API; they are not in the repository.
