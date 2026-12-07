// lib/labs/gradeCommands.ts
// Grades a command log by replaying it in a simulator: git (lib/labs/gitSim.ts, slice L4) and linux (lib/labs/linuxSim.ts, slice L5).
// Pure: the browser uses it for Run (sample checks), the server for Submit (every check) and for the author's "Run my solution".
import { evalFsRule, evalGitRule, evalUsedCommand } from "./evaluate";
import { replayGit } from "./gitSim";
import { replayLinux } from "./linuxSim";
import type { Check, CheckResult, GitRepoState, LinuxStarter } from "./types";

export function gradeGit(start: GitRepoState, checks: Check[], commands: string[]): CheckResult[] {
  const { state } = replayGit(start, commands);
  return checks.map((c) => {
    if (c.kind === "git-state") { const v = evalGitRule(state, c.rule); return { id: c.id, pass: v.pass, actual: v.detail }; }
    if (c.kind === "used-command") { const v = evalUsedCommand(commands, c); return { id: c.id, pass: v.pass, actual: v.detail }; }
    return { id: c.id, pass: false, actual: `a ${c.kind} test cannot check a git lab` };
  });
}

export function gradeLinux(start: LinuxStarter, checks: Check[], commands: string[]): CheckResult[] {
  const { tree } = replayLinux(start, commands);
  return checks.map((c) => {
    if (c.kind === "fs-state") { const v = evalFsRule(tree, c.rule); return { id: c.id, pass: v.pass, actual: v.detail }; }
    if (c.kind === "used-command") { const v = evalUsedCommand(commands, c); return { id: c.id, pass: v.pass, actual: v.detail }; }
    return { id: c.id, pass: false, actual: `a ${c.kind} test cannot check a linux lab` };
  });
}

// One entry point for both command labs, so pages and routes do not branch on the kind twice.
export function gradeCommandLab(kind: "git" | "linux", starter: unknown, checks: Check[], commands: string[]): CheckResult[] {
  return kind === "git" ? gradeGit((starter as { repo: GitRepoState }).repo, checks, commands) : gradeLinux(starter as LinuxStarter, checks, commands);
}
