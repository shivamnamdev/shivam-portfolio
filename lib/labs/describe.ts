// lib/labs/describe.ts
// A test in plain words, for the sample list on the learner page and the author's editor ("Branch feature exists"). Pure and unit-tested.
import type { Check, FsRule, GitRule } from "./types";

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
  }
}
