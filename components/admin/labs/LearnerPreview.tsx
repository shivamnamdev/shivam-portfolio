'use client';
import { learnerChallenge } from '@/lib/labs/learnerView';
import { DIFFICULTY_LABEL } from '@/lib/adminUi/labs';
import type { ChallengeBody, LabKind } from '@/lib/labs/types';

// What a learner will receive for this challenge, built by the same function the learner routes will use (lib/labs/learnerView.ts), so hidden
// answers, hint text and the solution are absent here exactly as they will be for learners. Text is shown as text, never as HTML.
export default function LearnerPreview({ slug, trackSlug, kind, body }: { slug: string; trackSlug: string; kind: LabKind; body: ChallengeBody }) {
  const v = learnerChallenge(slug, trackSlug, kind, body);
  return (
    <div data-testid="learner-preview" className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-bold text-white">{v.title}</h3>
        <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-stone-300">{DIFFICULTY_LABEL[v.difficulty as keyof typeof DIFFICULTY_LABEL] ?? v.difficulty}</span>
        <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-stone-300">{v.points} points</span>
        {v.open && <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">Open to everyone</span>}
        {v.tags.map((t) => <span key={t} className="rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">{t}</span>)}
      </div>
      <pre className="whitespace-pre-wrap font-sans text-stone-200">{v.statementMd}</pre>
      {v.constraintsMd && <pre className="whitespace-pre-wrap font-sans text-xs text-stone-400">{v.constraintsMd}</pre>}
      {v.samples.map((s) => (
        <div key={s.id} className="rounded-lg border border-white/10 bg-black/30 p-3">
          <p className="text-xs font-semibold text-stone-400">{s.name}</p>
          {s.kind === 'stdout' && <div className="mt-1 grid gap-2 sm:grid-cols-2"><div><p className="text-xs text-stone-500">Input</p><pre className="font-mono text-xs text-stone-200">{s.stdin || '(none)'}</pre></div><div><p className="text-xs text-stone-500">Expected output</p><pre className="font-mono text-xs text-stone-200">{s.expected}</pre></div></div>}
          {s.kind === 'call' && <pre className="mt-1 font-mono text-xs text-stone-200">{s.call} → {s.expected}</pre>}
          {(s.kind === 'git-state' || s.kind === 'fs-state') && <pre className="mt-1 font-mono text-xs text-stone-200">{JSON.stringify(s.rule)}</pre>}
          {s.kind === 'used-command' && <p className="mt-1 text-xs text-stone-200">{s.mustUse ? 'Use' : 'Do not use'} <code>{s.command}</code></p>}
        </div>
      ))}
      <p className="text-xs text-stone-400">Tests: {v.tests.map((t) => `${t.name}${t.visibility === 'hidden' ? ' (hidden)' : ''}`).join(', ')}. Hints: {v.hintCount}. The solution unlocks after the first submission.</p>
    </div>
  );
}
