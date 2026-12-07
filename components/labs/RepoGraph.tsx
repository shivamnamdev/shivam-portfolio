'use client';
// The learner's repository as a small commit graph: one lane per branch (main first), newest commit on top, branch names and HEAD at the tips.
// Drawn as SVG from the simulator state (lib/labs/gitSim.ts); no graph package. Text is rendered by React, so nothing is read as HTML.
import type { GitRepoState } from '@/lib/labs/types';
import { graphLayout } from '@/lib/labs/graphLayout';

const ROW = 30, LANE = 22, LEFT = 14, COLORS = ['#f59e0b', '#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#14b8a6'];

export default function RepoGraph({ repo }: { repo: GitRepoState }) {
  if (repo.initialized === false || repo.commits.length === 0) {
    return (
      <figure aria-label="Commit graph" data-testid="repo-graph" className="p-2 font-mono text-xs text-stone-500">
        {repo.initialized === false ? 'Not a git repository yet. Run git init to start one.' : `No commits yet on ${'branch' in repo.head ? repo.head.branch : 'HEAD'}. Add files and commit to make the first one.`}
      </figure>
    );
  }
  const { rows, row, lane, lanes } = graphLayout(repo);
  const headId = 'branch' in repo.head ? repo.branches[repo.head.branch] : repo.head.detached;
  const x = (id: string) => LEFT + (lane.get(id) ?? 0) * LANE;
  const y = (id: string) => 16 + (row.get(id) ?? 0) * ROW;
  const textX = LEFT + lanes * LANE + 8;
  return (
    <figure aria-label="Commit graph" data-testid="repo-graph" className="overflow-auto">
      <svg width={Math.max(320, textX + 420)} height={rows.length * ROW + 8} role="img" aria-label={`${rows.length} commits`}>
        {rows.flatMap((c) => c.parents.filter((p) => row.has(p)).map((p) => (
          <path key={`${c.id}-${p}`} d={`M${x(c.id)},${y(c.id)} C${x(c.id)},${y(c.id) + ROW / 2} ${x(p)},${y(p) - ROW / 2} ${x(p)},${y(p)}`}
            stroke={COLORS[(lane.get(p) ?? 0) % COLORS.length]} strokeWidth={2} fill="none" />
        )))}
        {rows.map((c) => {
          const tips = Object.entries(repo.branches).filter(([, t]) => t === c.id).map(([b]) => b);
          const isHead = c.id === headId;
          const label = [...tips.map((b) => ('branch' in repo.head && repo.head.branch === b ? `HEAD → ${b}` : b)), ...(isHead && 'detached' in repo.head ? ['HEAD'] : [])];
          return (
            <g key={c.id}>
              <circle cx={x(c.id)} cy={y(c.id)} r={isHead ? 7 : 5} fill={COLORS[(lane.get(c.id) ?? 0) % COLORS.length]} stroke={isHead ? '#fff' : 'none'} strokeWidth={2} />
              <text x={textX} y={y(c.id) + 4} fontSize={12} fontFamily="monospace" fill="#a8a29e">{c.id}</text>
              {label.length > 0 && <text x={textX + 70} y={y(c.id) + 4} fontSize={12} fontFamily="monospace" fontWeight="bold" fill="#f59e0b">({label.join(', ')})</text>}
              <text x={textX + 70 + (label.length ? label.join(', ').length * 7.4 + 22 : 0)} y={y(c.id) + 4} fontSize={12} fontFamily="monospace" fill="#e7e5e4">{c.message.length > 48 ? `${c.message.slice(0, 48)}…` : c.message}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
