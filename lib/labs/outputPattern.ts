// lib/labs/outputPattern.ts
// "pattern" compare mode of Python output tests (docs/architecture/labs-flexible-tests-and-code-rules.md section 5): placeholders such as {name} or
// {age:int} accept the learner's own values. Pure. One regular expression serves JavaScript and Python (numbered back-references, ASCII digits),
// so the TypeScript judge and the grader cannot disagree.

export const MAX_PLACEHOLDERS = 20;
export const MAX_PATTERN_LINE = 500;   // a longer printed line fails, which bounds the matching time

const TYPES: Record<string, string> = {
  text: "[^\\s](?:[^\\n]*?[^\\s])??",
  int: "[+-]?[0-9]+",
  number: "[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?",
};
const TOKEN = /\{\{|\}\}|\{([A-Za-z_][A-Za-z0-9_]*)(?::([A-Za-z]+))?\}|[{}]/g;

// Line ends made LF, spaces at line ends removed, blank lines at the start and the end removed. Leading spaces of the first line stay.
export const tidyOutput = (s: string) => s.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n").replace(/^\n+|\n+$/g, "");
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type Pattern = { ok: true; source: string } | { ok: false; message: string };

export function parsePattern(expected: string): Pattern {
  const text = tidyOutput(expected);
  const seen = new Map<string, { group: number; type: string }>();
  let source = "", last = 0, groups = 0, count = 0, afterPlaceholder = -1;
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index as number;
    source += literal(text.slice(last, at));
    last = at + m[0].length;
    if (m[0] === "{{" || m[0] === "}}") { source += literal(m[0][0]); continue; }
    const name = m[1];
    if (!name) return { ok: false, message: `a single "${m[0]}" is not a placeholder: write {name}, or {{ and }} for a real brace` };
    if (at === afterPlaceholder) return { ok: false, message: `put a space or other text between ${m[0]} and the placeholder before it` };
    afterPlaceholder = last;
    if (++count > MAX_PLACEHOLDERS) return { ok: false, message: `use at most ${MAX_PLACEHOLDERS} placeholders` };
    const type = m[2] ?? (name === "any" ? "text" : seen.get(name)?.type ?? "text");
    if (!Object.prototype.hasOwnProperty.call(TYPES, type)) return { ok: false, message: `${m[0]} has an unknown type: use text, int or number` };
    const before = seen.get(name);
    if (name !== "any" && before) {
      if (before.type !== type) return { ok: false, message: `{${name}} is used with two types` };
      source += `(?:\\${before.group})`;
      continue;
    }
    if (name === "any") source += `(?:${TYPES[type]})`;
    else { seen.set(name, { group: ++groups, type }); source += `(${TYPES[type]})`; }
  }
  return { ok: true, source: source + literal(text.slice(last)) };
}

export function matchPattern(actual: string, expected: string): boolean {
  const p = parsePattern(expected);
  const out = tidyOutput(actual);
  if (!p.ok || out.split("\n").some((l) => l.length > MAX_PATTERN_LINE)) return false;
  return new RegExp(`^(?:${p.source})$`).test(out);
}
