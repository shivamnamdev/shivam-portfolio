'use client';
// Slice L4: build a git challenge by doing it. A terminal on the git simulator, its commit graph and files.
// mode "start": run commands from the saved repository (or a new project) and keep the result as the learner's starting repository.
// mode "solution": run commands from the starting repository and keep them as the solution (the commands verify replays).
import { useState } from 'react';
import Terminal, { type TermLine } from '@/components/labs/Terminal';
import RepoGraph from '@/components/labs/RepoGraph';
import { ghostButtonClass } from '@/components/admin/ui';
import { repoState, runGit, startGit, type GitSim } from '@/lib/labs/gitSim';
import type { GitRepoState } from '@/lib/labs/types';

export default function RepoBuilder({ mode, start, fresh, empty, onUse }: {
  mode: 'start' | 'solution'; start: GitRepoState; fresh?: GitRepoState; empty?: GitRepoState;
  onUse: (result: { repo: GitRepoState; commands: string[] }) => void;
}) {
  const [sim, setSim] = useState<GitSim>(() => startGit(start));
  const [lines, setLines] = useState<TermLine[]>([]);
  const [cmds, setCmds] = useState<string[]>([]);
  const [used, setUsed] = useState(false);
  const restart = (from: GitRepoState) => { setSim(startGit(from)); setLines([]); setCmds([]); setUsed(false); };
  const onCommand = (c: string) => {
    if (c.trim() === 'clear') { setLines([]); return; }
    const r = runGit(sim, c);
    setSim(r.sim); setCmds((x) => [...x, c]); setLines((l) => [...l, { cmd: c, output: r.output, ok: r.ok }]); setUsed(false);
  };
  const repo = repoState(sim);
  const title = mode === 'start' ? 'Build the starting repository' : 'Record the solution';
  return (
    <div aria-label={title} role="group" className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
      <p className="text-xs text-stone-400">{mode === 'start'
        ? 'Type git and file commands; the repository below changes as you go. When it looks right, keep it as the starting repository. The files are those of the branch you end on.'
        : 'Solve the challenge here, starting from the starting repository. Keep the commands as the solution; "Run my solution against the tests" replays them.'}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="h-64 overflow-hidden rounded border border-white/10"><Terminal lines={lines} onCommand={onCommand} /></div>
        <div className="max-h-64 overflow-auto rounded border border-white/10 p-2">
          <RepoGraph repo={repo} />
          <p className="mt-2 text-xs text-stone-500">Files: <span className="font-mono text-stone-300">{Object.keys(repo.files).sort().join(', ') || 'none'}</span></p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ghostButtonClass} disabled={mode === 'solution' && !cmds.length}
          onClick={() => { onUse({ repo, commands: cmds }); setUsed(true); }}>
          {mode === 'start' ? 'Use this as the starting repository' : 'Use these commands as the solution'}
        </button>
        <button type="button" className={ghostButtonClass} onClick={() => restart(start)}>{mode === 'start' ? 'Start again from the saved repository' : 'Start again'}</button>
        {fresh && <button type="button" className={ghostButtonClass} onClick={() => restart(fresh)}>Start from a new project</button>}
        {empty && <button type="button" className={ghostButtonClass} onClick={() => restart(empty)}>Start from an empty folder (before git init)</button>}
        {used && <span role="status" className="self-center text-xs text-emerald-400">{mode === 'start' ? 'Starting repository updated. Save the draft to keep it.' : `Solution updated (${cmds.length} commands). Save the draft to keep it.`}</span>}
      </div>
    </div>
  );
}
