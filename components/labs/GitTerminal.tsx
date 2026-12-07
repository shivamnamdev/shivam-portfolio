'use client';
// A terminal for the git simulator: type a command, press Enter, see the answer. Up and Down walk through earlier commands.
// Output is shown as text (never HTML). The page owns the repository and the command log; this only shows lines and reports commands.
import { useEffect, useRef, useState } from 'react';

export type TermLine = { cmd: string; output: string; ok: boolean };

export default function GitTerminal({ lines, onCommand, disabled }: { lines: TermLine[]; onCommand: (cmd: string) => void; disabled?: boolean }) {
  const [value, setValue] = useState('');
  const [back, setBack] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  const typed = lines.map((l) => l.cmd);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [lines.length]);
  const send = () => { const c = value; if (!c.trim()) return; setValue(''); setBack(-1); onCommand(c); };
  return (
    <div className="flex h-full flex-col bg-[#0d1117] font-mono text-xs" data-testid="git-terminal">
      <div className="flex-1 space-y-1 overflow-auto p-3" role="log" aria-label="Terminal output" aria-live="polite">
        {lines.length === 0 && <p className="text-stone-500">Type a command and press Enter. Type help to see what this lab supports.</p>}
        {lines.map((l, i) => (
          <div key={i}>
            <p className="text-emerald-400"><span aria-hidden>$ </span>{l.cmd}</p>
            {l.output && <pre className={`whitespace-pre-wrap ${l.ok ? 'text-stone-300' : 'text-red-400'}`}>{l.output}</pre>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex items-center gap-2 border-t border-white/10 p-2">
        <span className="text-emerald-400" aria-hidden>$</span>
        <input
          aria-label="Command" value={value} disabled={disabled} maxLength={300} spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); return; }
            if (e.key === 'ArrowUp' && typed.length) { e.preventDefault(); const i = back < 0 ? typed.length - 1 : Math.max(0, back - 1); setBack(i); setValue(typed[i]); }
            if (e.key === 'ArrowDown' && back >= 0) { e.preventDefault(); const i = back + 1; if (i >= typed.length) { setBack(-1); setValue(''); } else { setBack(i); setValue(typed[i]); } }
          }}
          className="flex-1 bg-transparent text-stone-100 outline-none placeholder:text-stone-600" placeholder="git status"
        />
        <button type="button" onClick={send} disabled={disabled || !value.trim()} className="rounded bg-white/10 px-2 py-1 text-stone-200 disabled:opacity-40">Enter</button>
      </div>
    </div>
  );
}
