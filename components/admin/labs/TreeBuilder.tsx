'use client';
// Slice L5: build a Linux challenge by doing it. A terminal on the Linux simulator and its file tree.
// mode "start": run commands from the saved files (or a fresh home folder) and keep the result, and the folder you end in, as the learner's start.
// mode "solution": run commands from the starting files and keep them as the solution (the commands verify replays).
import { useState } from 'react';
import Terminal, { type TermLine } from '@/components/labs/Terminal';
import FileTree from '@/components/labs/FileTree';
import { ghostButtonClass } from '@/components/admin/ui';
import { promptOf, runLinux, startLinux, starterOf, type LinuxSim } from '@/lib/labs/linuxSim';
import type { LinuxStarter } from '@/lib/labs/types';

export default function TreeBuilder({ mode, start, fresh, onUse }: {
  mode: 'start' | 'solution'; start: LinuxStarter; fresh?: LinuxStarter;
  onUse: (result: { starter: LinuxStarter; commands: string[] }) => void;
}) {
  const [sim, setSim] = useState<LinuxSim>(() => startLinux(start));
  const [lines, setLines] = useState<TermLine[]>([]);
  const [cmds, setCmds] = useState<string[]>([]);
  const [used, setUsed] = useState(false);
  const restart = (from: LinuxStarter) => { setSim(startLinux(from)); setLines([]); setCmds([]); setUsed(false); };
  const onCommand = (c: string) => {
    if (c.trim() === 'clear') { setLines([]); return; }
    const r = runLinux(sim, c);
    setLines((l) => [...l, { cmd: c, output: r.output, ok: r.ok, prompt: promptOf(sim) }]);
    setSim(r.sim); setCmds((x) => [...x, c]); setUsed(false);
  };
  const title = mode === 'start' ? 'Build the starting files' : 'Record the solution';
  return (
    <div aria-label={title} role="group" className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
      <p className="text-xs text-stone-400">{mode === 'start'
        ? 'Create the folders and files the learner starts with (mkdir, echo "text" > file, chmod ...). When it looks right, keep it. The folder you end in is where the learner starts.'
        : 'Solve the challenge here, starting from the starting files. Keep the commands as the solution; "Run my solution against the tests" replays them.'}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="h-64 overflow-hidden rounded border border-white/10"><Terminal lines={lines} onCommand={onCommand} prompt={promptOf(sim)} placeholder="mkdir projects" /></div>
        <div className="max-h-64 overflow-auto rounded border border-white/10 p-2"><FileTree sim={sim} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ghostButtonClass} disabled={mode === 'solution' && !cmds.length}
          onClick={() => { onUse({ starter: starterOf(sim), commands: cmds }); setUsed(true); }}>
          {mode === 'start' ? 'Use these as the starting files' : 'Use these commands as the solution'}
        </button>
        <button type="button" className={ghostButtonClass} onClick={() => restart(start)}>{mode === 'start' ? 'Start again from the saved files' : 'Start again'}</button>
        {fresh && <button type="button" className={ghostButtonClass} onClick={() => restart(fresh)}>Start from an empty home folder</button>}
        {used && <span role="status" className="self-center text-xs text-emerald-400">{mode === 'start' ? `Starting files updated (the learner starts in ${sim.cwd}). Save the draft to keep them.` : `Solution updated (${cmds.length} commands). Save the draft to keep it.`}</span>}
      </div>
    </div>
  );
}
