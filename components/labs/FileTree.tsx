'use client';
// The files of a Linux lab as an indented list: folders first-level to deepest, the folder you are in marked, a file's text shown on click.
// Text only (never HTML). The page owns the simulator; this only reads it.
import { useState } from 'react';
import { listTree, type LinuxSim } from '@/lib/labs/linuxSim';

export default function FileTree({ sim }: { sim: LinuxSim }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = listTree(sim);
  const entry = open ? sim.fs[open] : undefined;
  return (
    <div data-testid="file-tree" className="space-y-2 font-mono text-xs">
      <ul aria-label="Files and folders" className="space-y-0.5">
        <li className={`text-stone-400 ${sim.cwd === '/' ? 'font-bold text-amber-300' : ''}`}>/</li>
        {rows.map((r) => (
          <li key={r.path} style={{ paddingLeft: `${(r.depth + 1) * 14}px` }}>
            {r.dir
              ? <span className={sim.cwd === r.path ? 'font-bold text-amber-300' : 'text-sky-300'}>{r.name}/{sim.cwd === r.path && <span className="font-normal text-stone-500"> (you are here)</span>}</span>
              : <button type="button" onClick={() => setOpen(open === r.path ? null : r.path)} aria-expanded={open === r.path}
                  className={`text-left hover:underline ${open === r.path ? 'text-white' : 'text-stone-300'}`}>{r.name}</button>}
          </li>
        ))}
      </ul>
      {open && entry && 'text' in entry && (
        <div className="rounded border border-white/10 bg-black/40 p-2">
          <p className="text-stone-500">{open} · mode {entry.mode}</p>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-stone-200">{entry.text || '(empty)'}</pre>
        </div>
      )}
    </div>
  );
}
