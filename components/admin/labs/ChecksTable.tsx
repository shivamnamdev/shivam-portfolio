'use client';
import { ghostButtonClass, inputClass } from '@/components/admin/ui';
import { CHECK_KINDS_FOR, CHECK_KIND_LABEL, GIT_FIELD_LABEL, GIT_RULE_TYPES, emptyCheckRow, gitRuleFormToJson, gitRuleToForm, nextCheckId, type CheckRow, type GitRuleForm } from '@/lib/adminUi/labs';
import type { LabKind } from '@/lib/labs/types';

// The tests of a challenge, one card per test. Sample tests are shown to learners (input and expected); hidden tests only by name.
const RULE_HELP: Record<string, string> = {
  'fs-state': '{ "type": "is-dir", "path": "/home/learner/projects" } — types: exists, absent, is-dir, file-equals, file-contains, mode',
};

export default function ChecksTable({ kind, rows, onChange }: { kind: LabKind; rows: CheckRow[]; onChange: (rows: CheckRow[]) => void }) {
  const set = (i: number, patch: Partial<CheckRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = (visibility: 'sample' | 'hidden') => onChange([...rows, emptyCheckRow(CHECK_KINDS_FOR[kind][0], nextCheckId(rows), visibility)]);
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= rows.length) return; const next = [...rows]; [next[i], next[j]] = [next[j], next[i]]; onChange(next); };
  const label = 'block text-xs font-semibold text-stone-400';
  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <fieldset key={i} aria-label={`Test ${i + 1}`} className="rounded-lg border border-white/10 bg-black/20 p-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <label className={label}>Name<input value={r.name} maxLength={80} onChange={(e) => set(i, { name: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <label className={label}>Id<input value={r.id} maxLength={40} onChange={(e) => set(i, { id: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
            <label className={label}>Shown to learners
              <select value={r.visibility} onChange={(e) => set(i, { visibility: e.target.value as CheckRow['visibility'] })} className={`${inputClass} mt-1 font-normal`}>
                <option value="sample">Sample (input and answer shown)</option><option value="hidden">Hidden (only pass or fail)</option></select></label>
            <label className={label}>What it checks
              <select value={r.kind} onChange={(e) => set(i, { kind: e.target.value as CheckRow['kind'] })} className={`${inputClass} mt-1 font-normal`}>
                {CHECK_KINDS_FOR[kind].map((k) => <option key={k} value={k}>{CHECK_KIND_LABEL[k]}</option>)}</select></label>
          </div>
          {r.kind === 'stdout' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={label}>Input (what the program reads, one line per input())<textarea rows={3} value={r.stdin} onChange={(e) => set(i, { stdin: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Expected output<textarea rows={3} value={r.expected} onChange={(e) => set(i, { expected: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>How to compare
                <select value={r.compare} onChange={(e) => set(i, { compare: e.target.value as CheckRow['compare'] })} className={`${inputClass} mt-1 font-normal`}>
                  <option value="trim">Ignore spaces at line ends and blank lines at the end</option><option value="exact">Exactly the same</option><option value="ignore-case">Also ignore upper and lower case</option></select></label>
            </div>
          )}
          {r.kind === 'call' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className={label}>Call<input value={r.call} placeholder="add(2, 3)" onChange={(e) => set(i, { call: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Expected value<input value={r.expected} placeholder="5" onChange={(e) => set(i, { expected: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Setup before the call (optional)<input value={r.setup} placeholder="data = [3, 1, 2]" onChange={(e) => set(i, { setup: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
            </div>
          )}
          {r.kind === 'git-state' && (() => {
            const g = gitRuleToForm(r.ruleJson);
            const spec = GIT_RULE_TYPES.find((t) => t.type === g.type)!;
            const put = (patch: Partial<GitRuleForm>) => set(i, { ruleJson: gitRuleFormToJson({ ...g, ...patch }) });
            return (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className={label}>Rule
                  <select value={g.type} onChange={(e) => put({ type: e.target.value as GitRuleForm['type'] })} className={`${inputClass} mt-1 font-normal`}>
                    {GIT_RULE_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select></label>
                {spec.fields.map((k) => (
                  <label key={k} className={label}>{GIT_FIELD_LABEL[k]}
                    {k === 'text' && g.type === 'file-equals'
                      ? <textarea rows={2} value={g[k]} onChange={(e) => put({ [k]: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} />
                      : <input value={g[k]} inputMode={k === 'min' || k === 'max' ? 'numeric' : undefined} onChange={(e) => put({ [k]: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} />}
                  </label>
                ))}
              </div>
            );
          })()}
          {r.kind === 'fs-state' && (
            <label className={`${label} mt-3`}>Rule (JSON)<textarea rows={3} value={r.ruleJson} onChange={(e) => set(i, { ruleJson: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} />
              <span className="mt-1 block font-normal text-stone-500">{RULE_HELP[r.kind]}</span></label>
          )}
          {r.kind === 'used-command' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={label}>{kind === 'git' ? 'Command (git-merge for git merge, git-switch, ...)' : 'Command word'}<input value={r.command} placeholder={kind === 'git' ? 'git-merge' : 'grep'} onChange={(e) => set(i, { command: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Rule
                <select value={r.mustUse ? 'must' : 'never'} onChange={(e) => set(i, { mustUse: e.target.value === 'must' })} className={`${inputClass} mt-1 font-normal`}>
                  <option value="must">The learner must use it</option><option value="never">The learner must not use it</option></select></label>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" className={ghostButtonClass} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move test ${i + 1} up`}>Up</button>
            <button type="button" className={ghostButtonClass} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move test ${i + 1} down`}>Down</button>
            <button type="button" className={ghostButtonClass} onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`Remove test ${i + 1}`}>Remove</button>
          </div>
        </fieldset>
      ))}
      <div className="flex gap-2">
        <button type="button" className={ghostButtonClass} onClick={() => add('sample')}>Add sample test</button>
        <button type="button" className={ghostButtonClass} onClick={() => add('hidden')}>Add hidden test</button>
      </div>
    </div>
  );
}
