// lib/labs/graphLayout.ts
// Where each commit sits in the learner's commit graph (components/labs/RepoGraph.tsx): one lane per branch, main first, newest on top.
// A commit takes the lane of the first branch (in that order) whose first-parent line reaches it. Pure and unit-tested.
import type { GitRepoState } from "./types";

export function graphLayout(repo: GitRepoState) {
  const byId = new Map(repo.commits.map((c) => [c.id, c]));
  const names = Object.keys(repo.branches).sort((a, b) => (a === "main" || a === "master" ? -1 : b === "main" || b === "master" ? 1 : a.localeCompare(b)));
  const lane = new Map<string, number>();
  let lanes = 0;
  for (const name of names) {
    let id: string | undefined = repo.branches[name], used = false;
    while (id && !lane.has(id) && byId.has(id)) { lane.set(id, lanes); used = true; id = byId.get(id)!.parents[0]; }
    if (used) lanes++;
  }
  for (const c of repo.commits) if (!lane.has(c.id)) lane.set(c.id, lanes);
  if (repo.commits.some((c) => lane.get(c.id) === lanes)) lanes++;
  const rows = [...repo.commits].reverse();
  const row = new Map(rows.map((c, i) => [c.id, i]));
  return { rows, row, lane, lanes: Math.max(lanes, 1) };
}

