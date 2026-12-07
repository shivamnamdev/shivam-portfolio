// lib/labs/commandLab.ts
// One small interface over the two command simulators (git, slice L4; linux, slice L5), so the learner page and the admin builders
// handle a terminal lab the same way whatever its kind. Pure: no browser or server dependency.
import { runGit, startGit, type GitSim } from "./gitSim";
import { promptOf, runLinux, startLinux, type LinuxSim } from "./linuxSim";
import type { GitStarter, LinuxStarter } from "./types";

export type CommandKind = "git" | "linux";
export type CommandState = { kind: "git"; sim: GitSim } | { kind: "linux"; sim: LinuxSim };
export type CommandLine = { cmd: string; output: string; ok: boolean; prompt: string };

export const isCommandKind = (k: string): k is CommandKind => k === "git" || k === "linux";
export const PLACEHOLDER: Record<CommandKind, string> = { git: "git status", linux: "ls -l" };

export function startCommandLab(kind: CommandKind, starter: unknown): CommandState {
  return kind === "git" ? { kind, sim: startGit((starter as GitStarter).repo) } : { kind, sim: startLinux(starter as LinuxStarter) };
}

// The prompt the terminal shows before the next command: "$" for git, "learner@labs:~/projects$" for linux.
export function promptFor(s: CommandState): string { return s.kind === "git" ? "$" : promptOf(s.sim); }

export function runCommand(s: CommandState, line: string): { state: CommandState; line: CommandLine } {
  const prompt = promptFor(s);
  if (s.kind === "git") { const r = runGit(s.sim, line); return { state: { kind: "git", sim: r.sim }, line: { cmd: line, output: r.output, ok: r.ok, prompt } }; }
  const r = runLinux(s.sim, line);
  return { state: { kind: "linux", sim: r.sim }, line: { cmd: line, output: r.output, ok: r.ok, prompt } };
}

// Rebuilds a terminal from a saved command log (the same replay the server does for Submit). "clear" empties the screen only.
export function replayCommands(kind: CommandKind, starter: unknown, cmds: string[]): { state: CommandState; lines: CommandLine[] } {
  let state = startCommandLab(kind, starter);
  let lines: CommandLine[] = [];
  for (const c of cmds) {
    if (c.trim() === "clear") { lines = []; continue; }
    const r = runCommand(state, c);
    state = r.state; lines.push(r.line);
  }
  return { state, lines };
}
