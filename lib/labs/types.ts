// lib/labs/types.ts
// Open Labs data shapes (docs/architecture/open-labs.md section 4). Plain types and constants only: no database, no network.

export const LAB_KINDS = ["python", "git", "linux"] as const;
export type LabKind = (typeof LAB_KINDS)[number];
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// ---- Limits (one place, so the validators and the tests agree) ----
export const LIMITS = {
  title: 120, statement: 20_000, constraints: 5_000, explanation: 10_000, code: 20_000, hint: 500, hints: 5, tags: 8, tagLength: 30,
  checks: 30, expected: 5_000, stdin: 5_000, call: 500, commands: 50, command: 300, points: 1000, nodes: 500, depth: 10, fileText: 20_000, commits: 100,
  trackDescription: 1_000, timeLimitMs: 20_000, files: 5, fileName: 40, filesTotal: 50_000,
} as const;

// ---- Starting states of the simulators (git: lib/labs/gitSim.ts, slice L4; linux: lib/labs/linuxSim.ts, slice L5) ----
export type FsNode = { dir: Record<string, FsNode>; mode?: string } | { file: string; mode?: string };
export type GitCommit = { id: string; message: string; parents: string[] };
export type GitRepoState = {
  commits: GitCommit[];
  branches: Record<string, string>;            // branch name -> tip commit id
  head: { branch: string } | { detached: string };
  files: Record<string, string>;               // the working tree: path -> text
  initialized?: false;                         // an empty folder before `git init` (slice L6); absent means a repository
};

// ---- Rules a check can use ----
export type GitRule =
  | { type: "branch-exists"; name: string }
  | { type: "branch-absent"; name: string }
  | { type: "head-on"; branch: string }
  | { type: "commit-count"; branch: string; min?: number; max?: number }
  | { type: "file-equals"; path: string; text: string }
  | { type: "file-contains"; path: string; text: string }
  | { type: "last-commit-message-contains"; branch: string; text: string }
  | { type: "commit-message-contains"; branch: string; text: string }   // any commit on the branch (slice L6)
  | { type: "file-exists"; path: string }                                // a file in the working tree (slice L6)
  | { type: "merged"; branch: string; into: string };

export type FsRule =
  | { type: "exists"; path: string }
  | { type: "absent"; path: string }
  | { type: "is-dir"; path: string }
  | { type: "file-equals"; path: string; text: string }
  | { type: "file-contains"; path: string; text: string }
  | { type: "mode"; path: string; mode: string };

export const CODE_CONSTRUCTS = ["for", "while", "loop", "if", "def", "class", "try", "comprehension", "f-string", "recursion"] as const;
export type CodeConstruct = (typeof CODE_CONSTRUCTS)[number];
export type CodeRule =
  | { type: "uses" | "avoids"; construct: CodeConstruct }
  | { type: "defines-function"; name: string; params?: number }
  | { type: "calls" | "never-calls"; name: string }
  | { type: "never-imports"; module: string }
  | { type: "prints-variable" };

export type Visibility = "sample" | "hidden";
type Base = { id: string; name: string; visibility: Visibility };
export type CompareMode = "exact" | "trim" | "ignore-case" | "pattern";   // pattern: lib/labs/outputPattern.ts
export type FileMap = Record<string, string>;   // Python labs: file name -> text, put in the working folder before the program runs (docs/architecture/labs-multi-file.md)
export type StdoutCheck = Base & { kind: "stdout"; stdin?: string; expected: string; compare: CompareMode; files?: FileMap };
export type CallCheck = Base & { kind: "call"; setup?: string; call: string; expected: string; files?: FileMap };
// The program runs once with `stdin`, then the file `path` it left in the working folder is compared with `expected` (F2).
export type FileCheck = Base & { kind: "file"; stdin?: string; path: string; expected: string; compare: CompareMode; files?: FileMap };
export type CodeCheck = Base & { kind: "code"; rule: CodeRule };   // judged from the code's structure, not from what it does
export type GitStateCheck = Base & { kind: "git-state"; rule: GitRule };
export type FsStateCheck = Base & { kind: "fs-state"; rule: FsRule };
export type UsedCommandCheck = Base & { kind: "used-command"; command: string; mustUse: boolean };
export type Check = StdoutCheck | CallCheck | FileCheck | CodeCheck | GitStateCheck | FsStateCheck | UsedCommandCheck;
export type PythonCheck = StdoutCheck | CallCheck | FileCheck | CodeCheck;

export type PythonStarter = { code: string; stdinSample?: string; files?: FileMap };   // files: starting files every run and every test begins with
export type GitStarter = { repo: GitRepoState };
export type LinuxStarter = { tree: FsNode; cwd: string };
export type Starter = PythonStarter | GitStarter | LinuxStarter;
export type PythonSolution = { code: string; explanationMd?: string };
export type CommandSolution = { commands: string[]; explanationMd?: string };
export type Solution = PythonSolution | CommandSolution;

// The part of a challenge the author edits. The stored document keeps a draft copy and the published copy (like the curriculum).
export type ChallengeBody = {
  title: string; difficulty: Difficulty; tags: string[]; points: number; order: number;
  open: boolean;                               // no longer used: every published challenge is open to everyone (labs-open-and-solution-points.md); kept so stored documents stay valid
  statementMd: string; constraintsMd?: string;
  starter: Starter; checks: Check[]; hints: string[]; solution: Solution; timeLimitMs?: number;
};

export type Track = { title: string; kind: LabKind; courseSlug?: string; description: string; order: number };

export type CheckResult = { id: string; pass: boolean; actual?: string; error?: boolean };   // error: the program stopped with an exception
