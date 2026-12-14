// lib/labs/files.ts
// Starting files of a Python lab (docs/architecture/labs-multi-file.md): the name and size rules, shared by the validator, the admin editor and the learner view.
// Names are flat (no folders), so a program can only ever see plain files beside it and nothing can climb out of the working folder.
import { LIMITS, type FileMap, type Starter } from "./types";

export const FILE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

// Why a name is not allowed, or null when it is.
export function fileNameProblem(name: string): string | null {
  if (!name) return "needs a name";
  if (name.length > LIMITS.fileName) return `name must be at most ${LIMITS.fileName} characters`;
  if (name === "main.py") return "main.py is the learner's own file";
  if (!FILE_NAME.test(name)) return "name may hold only letters, digits, dots, dashes and underscores, and cannot start with a dot or hold a folder";
  return null;
}

// Why a set of files is not allowed, or null when it is. `files` comes from stored data, so its shape is checked too.
export function filesProblem(files: unknown): string | null {
  if (!files || typeof files !== "object" || Array.isArray(files)) return "must be an object of file names and texts";
  const entries = Object.entries(files as Record<string, unknown>);
  if (entries.length > LIMITS.files) return `can hold at most ${LIMITS.files} files`;
  let total = 0;
  for (const [name, text] of entries) {
    const p = fileNameProblem(name);
    if (p) return `${name}: ${p}`;
    if (typeof text !== "string") return `${name} must be text`;
    if (text.length > LIMITS.fileText) return `${name} must be at most ${LIMITS.fileText} characters`;
    if (text.includes("\u0000")) return `${name} must not contain a NUL character`;
    total += text.length;
  }
  return total > LIMITS.filesTotal ? `files together must be at most ${LIMITS.filesTotal} characters` : null;
}

// The starting files of a Python lab; none for other kinds or when the author gave none.
export function starterFiles(starter: Starter | undefined): FileMap | undefined {
  const f = starter && "code" in starter ? starter.files : undefined;
  return f && Object.keys(f).length ? f : undefined;
}

// What one test starts with: the lab's files, with the test's own files replacing those of the same name.
export function filesForCheck(starter: FileMap | undefined, own: FileMap | undefined): FileMap {
  return { ...(starter ?? {}), ...(own ?? {}) };
}
