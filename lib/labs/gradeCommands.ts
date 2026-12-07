// lib/labs/gradeCommands.ts
// Grades a command log against git checks by replaying it in the simulator (lib/labs/gitSim.ts). Pure: the browser uses it for Run (sample checks),
// the server for Submit (every check) and for the author's "Run my solution". Linux joins in slice L5.
import { evalGitRule, evalUsedCommand } from "./evaluate";
import { replayGit } from "./gitSim";
import type { Check, CheckResult, GitRepoState } from "./types";

export function gradeGit(start: GitRepoState, checks: Check[], commands: string[]): CheckResult[] {
  const { state } = replayGit(start, commands);
  return checks.map((c) => {
    if (c.kind === "git-state") { const v = evalGitRule(state, c.rule); return { id: c.id, pass: v.pass, actual: v.detail }; }
    if (c.kind === "used-command") { const v = evalUsedCommand(commands, c); return { id: c.id, pass: v.pass, actual: v.detail }; }
    return { id: c.id, pass: false, actual: `a ${c.kind} test cannot check a git lab` };
  });
}
