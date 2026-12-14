// lib/labs/describe.ts
// A test in plain words, for the sample list on the learner page and the author's editor ("Branch feature exists"). Pure and unit-tested.
import type { Check, CodeConstruct, CodeRule, FsRule, GitRule } from "./types";

const CONSTRUCT: Record<CodeConstruct, string> = {
  for: "a for loop", while: "a while loop", loop: "a loop", if: "an if statement", def: "a function", class: "a class", try: "try and except",
  comprehension: "a comprehension", "f-string": "an f-string", recursion: "recursion",
};
const params = (n: number) => `${n} parameter${n === 1 ? "" : "s"}`;

// The rule as an instruction, shown before the learner submits.
export function describeCodeRule(r: CodeRule): string {
  switch (r.type) {
    case "uses": return `Use ${CONSTRUCT[r.construct]}`;
    case "avoids": return `Do not use ${CONSTRUCT[r.construct]}`;
    case "defines-function": return `Define a function ${r.name}${r.params === undefined ? "" : ` with ${params(r.params)}`}`;
    case "calls": return `Use ${r.name}()`;
    case "never-calls": return `Do not use ${r.name}()`;
    case "never-imports": return `Do not import ${r.module}`;
    case "prints-variable": return "Print a variable, not only typed-in values";
  }
}
// What the learner reads when the rule fails.
export function codeRuleFailure(r: CodeRule): string {
  switch (r.type) {
    case "uses": return `Your code does not use ${CONSTRUCT[r.construct]}`;
    case "avoids": return `Your code uses ${CONSTRUCT[r.construct]}, which this question does not allow`;
    case "defines-function": return `Your code does not define a function ${r.name}${r.params === undefined ? "" : ` with ${params(r.params)}`}`;
    case "calls": return `Your code does not use ${r.name}()`;
    case "never-calls": return `Your code uses ${r.name}(), which this question does not allow`;
    case "never-imports": return `Your code imports ${r.module}, which this question does not allow`;
    case "prints-variable": return "Every print() shows only typed-in values: store the value in a variable and print that";
  }
}

export function describeGitRule(r: GitRule): string {
  switch (r.type) {
    case "branch-exists": return `Branch ${r.name} exists`;
    case "branch-absent": return `Branch ${r.name} does not exist`;
    case "head-on": return `You are on branch ${r.branch}`;
    case "commit-count": {
      const range = r.min !== undefined && r.max !== undefined ? (r.min === r.max ? `exactly ${r.min}` : `${r.min} to ${r.max}`) : r.min !== undefined ? `at least ${r.min}` : r.max !== undefined ? `at most ${r.max}` : "any number of";
      return `Branch ${r.branch} has ${range} commit${r.min === 1 && r.max === 1 ? "" : "s"}`;
    }
    case "file-equals": return `File ${r.path} holds exactly the expected text`;
    case "file-contains": return `File ${r.path} contains "${r.text.length > 40 ? `${r.text.slice(0, 40)}…` : r.text}"`;
    case "last-commit-message-contains": return `The last commit on ${r.branch} mentions "${r.text}"`;
    case "commit-message-contains": return `A commit on ${r.branch} mentions "${r.text}"`;
    case "file-exists": return `File ${r.path} exists`;
    case "merged": return `Branch ${r.branch} is merged into ${r.into}`;
  }
}

export function describeFsRule(r: FsRule): string {
  switch (r.type) {
    case "exists": return `${r.path} exists`;
    case "absent": return `${r.path} does not exist`;
    case "is-dir": return `${r.path} is a folder`;
    case "file-equals": return `${r.path} holds exactly the expected text`;
    case "file-contains": return `${r.path} contains "${r.text.length > 40 ? `${r.text.slice(0, 40)}…` : r.text}"`;
    case "mode": return `${r.path} has mode ${r.mode}`;
  }
}

export function describeCheck(c: Check): string {
  switch (c.kind) {
    case "git-state": return describeGitRule(c.rule);
    case "fs-state": return describeFsRule(c.rule);
    case "used-command": {
      const name = c.command.startsWith("git-") ? `git ${c.command.slice(4)}` : c.command;
      return c.mustUse ? `You use ${name}` : `You do not use ${name}`;
    }
    case "stdout": return `Prints the expected output`;
    case "call": return `${c.call} returns ${c.expected}`;
    case "file": return `File ${c.path} holds the expected text`;
    case "code": return describeCodeRule(c.rule);
  }
}
