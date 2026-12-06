// lib/amdGuard.ts
// SCP-140: the code editor (Monaco) installs a global AMD `define` with `define.amd`. A plain script that detects it (pyodide.js carries
// error-stack-parser, which does) then registers itself through Monaco's loader, and the loader asks our own server for /learning/stackframe.js.
// Hide `define.amd` while such a script loads, then put it back.
export function hideAmd(w: { define?: { amd?: unknown } }): () => void {
  const def: any = w.define;
  if (!def || typeof def !== "function" || !("amd" in def)) return () => {};
  const saved = def.amd;
  def.amd = undefined;
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    def.amd = saved;
  };
}
