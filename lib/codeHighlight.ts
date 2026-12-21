// lib/codeHighlight.ts
// A tiny colouring of Python-looking lines for the home page lab (SCP-170). It returns tokens, never HTML, so nothing can be injected.
export type CodeToken = { text: string; kind: 'plain' | 'name' | 'string' };

const BUILTINS = new Set(['print', 'input', 'len', 'range', 'int', 'str']);

// One line to tokens: text in quotes is a string (an unfinished string counts too, so typing looks right), built-in calls and the name being
// assigned are "name", everything else is plain. Joining the token texts always gives the line back unchanged.
export function tokenizeLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  const push = (text: string, kind: CodeToken['kind']) => { if (text) out.push({ text, kind }); };
  const parts = line.split(/("[^"]*"?)/);
  parts.forEach((part, i) => {
    if (i % 2 === 1) { push(part, 'string'); return; }
    let rest = part;
    if (i === 0) {
      const m = rest.match(/^(\s*)([A-Za-z_]\w*)(?=\s*=)/);
      if (m) { push(m[1], 'plain'); push(m[2], 'name'); rest = rest.slice(m[0].length); }
    }
    rest.split(/(\b[A-Za-z_]\w*\b)/).forEach((w) => push(w, BUILTINS.has(w) ? 'name' : 'plain'));
  });
  return out;
}

export function tokenize(code: string): CodeToken[][] {
  return code.split('\n').map(tokenizeLine);
}

// The first `count` characters of the code, as it looks while being typed.
export function typedPrefix(code: string, count: number): string {
  return code.slice(0, Math.max(0, Math.min(count, code.length)));
}
