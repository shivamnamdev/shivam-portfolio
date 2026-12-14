'use client';
import { ghostButtonClass, inputClass } from '@/components/admin/ui';
import {
  CHECK_KINDS_FOR, CHECK_KIND_LABEL, CODE_FIELD_LABEL, CODE_RULE_TYPES, codeRuleFormToJson, codeRuleToForm, FS_FIELD_LABEL, FS_RULE_TYPES, GIT_FIELD_LABEL, GIT_RULE_TYPES, emptyCheckRow, fsRuleFormToJson, fsRuleToForm,
  gitRuleFormToJson, gitRuleToForm, nextCheckId, type CheckRow,
} from '@/lib/adminUi/labs';
import { CODE_CONSTRUCTS, type LabKind } from '@/lib/labs/types';
import FilesEditor from '@/components/admin/labs/FilesEditor';

// The tests of a challenge, one card per test. Sample tests are shown to learners (input and expected); hidden tests only by name.
// Git and file rules are a rule picker plus only the fields that rule needs; the row keeps the rule as JSON.
type RuleSpec = { type: string; label: string; fields: string[] };
const RULES = {
  code: { types: CODE_RULE_TYPES as RuleSpec[], labels: CODE_FIELD_LABEL as Record<string, string>, toForm: codeRuleToForm as (j: string) => Record<string, string>, toJson: codeRuleFormToJson as unknown as (f: Record<string, string>) => string },
  'git-state': { types: GIT_RULE_TYPES as RuleSpec[], labels: GIT_FIELD_LABEL as Record<string, string>, toForm: gitRuleToForm as (j: string) => Record<string, string>, toJson: gitRuleFormToJson as unknown as (f: Record<string, string>) => string },
  'fs-state': { types: FS_RULE_TYPES as RuleSpec[], labels: FS_FIELD_LABEL as Record<string, string>, toForm: fsRuleToForm as (j: string) => Record<string, string>, toJson: fsRuleFormToJson as unknown as (f: Record<string, string>) => string },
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
              <select value={r.visibility} disabled={r.kind === 'code'} onChange={(e) => set(i, { visibility: e.target.value as CheckRow['visibility'] })} className={`${inputClass} mt-1 font-normal`}>
                <option value="sample">Sample (input and answer shown)</option><option value="hidden">Hidden (only pass or fail)</option></select></label>
            <label className={label}>What it checks
              <select value={r.kind} onChange={(e) => set(i, { kind: e.target.value as CheckRow['kind'], ...(e.target.value === 'code' ? { visibility: 'sample' as const } : {}) })} className={`${inputClass} mt-1 font-normal`}>
                {CHECK_KINDS_FOR[kind].map((k) => <option key={k} value={k}>{CHECK_KIND_LABEL[k]}</option>)}</select></label>
          </div>
          {r.kind === 'stdout' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={label}>Input (what the program reads, one line per input())<textarea rows={3} value={r.stdin} onChange={(e) => set(i, { stdin: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Expected output<textarea rows={3} value={r.expected} onChange={(e) => set(i, { expected: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>How to compare
                <select value={r.compare} onChange={(e) => set(i, { compare: e.target.value as CheckRow['compare'] })} className={`${inputClass} mt-1 font-normal`}>
                  <option value="trim">Ignore spaces at line ends and blank lines at the end</option><option value="exact">Exactly the same</option><option value="ignore-case">Also ignore upper and lower case</option><option value="pattern">Pattern: accept any value in {'{ }'}</option></select></label>
              {r.compare === 'pattern' && <p className="text-xs text-stone-400 sm:col-span-2">Write {'{name}'}, {'{age:int}'}, {'{price:number}'} or {'{any}'} where the learner chooses the value. A name used twice must have the same value. Use {'{{'} and {'}}'} for a real brace.</p>}
            </div>
          )}
          {r.kind === 'file' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={label}>File the program writes<input value={r.path} placeholder="report.txt" onChange={(e) => set(i, { path: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Input (what the program reads, one line per input())<textarea rows={2} value={r.stdin} onChange={(e) => set(i, { stdin: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Expected text of the file<textarea rows={3} value={r.expected} onChange={(e) => set(i, { expected: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>How to compare
                <select value={r.compare} onChange={(e) => set(i, { compare: e.target.value as CheckRow['compare'] })} className={`${inputClass} mt-1 font-normal`}>
                  <option value="trim">Ignore spaces at line ends and blank lines at the end</option><option value="exact">Exactly the same</option><option value="ignore-case">Also ignore upper and lower case</option><option value="pattern">Pattern: accept any value in {'{ }'}</option></select></label>
              <p className="text-xs text-stone-400 sm:col-span-2">The program runs once, then the file it left in its working folder is compared. Learners see the expected text of a sample test.</p>
            </div>
          )}
          {kind === 'python' && (r.kind === 'stdout' || r.kind === 'call' || r.kind === 'file') && (
            <details className="mt-3" open={r.files.length > 0}>
              <summary className="cursor-pointer text-xs font-semibold text-stone-400">Files for this test only ({r.files.length}): a file with the same name replaces the lab's file</summary>
              <div className="mt-2"><FilesEditor label={`Files for test ${i + 1}`} rows={r.files} onChange={(files) => set(i, { files })} /></div>
            </details>
          )}
          {r.kind === 'call' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className={label}>Call<input value={r.call} placeholder="add(2, 3)" onChange={(e) => set(i, { call: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Expected value<input value={r.expected} placeholder="5" onChange={(e) => set(i, { expected: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <label className={label}>Setup before the call (optional)<input value={r.setup} placeholder="data = [3, 1, 2]" onChange={(e) => set(i, { setup: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
            </div>
          )}
          {r.kind === 'code' && <p className="mt-3 text-xs text-stone-400">Read from the code, not from what it prints. Learners see the rule, and a failed rule gives 0 points. Give the test a name that tells the learner what to do.</p>}
          {(r.kind === 'code' || r.kind === 'git-state' || r.kind === 'fs-state') && (() => {
            const R = RULES[r.kind];
            const g = R.toForm(r.ruleJson);
            const spec = R.types.find((t) => t.type === g.type) ?? R.types[0];
            const put = (patch: Record<string, string>) => set(i, { ruleJson: R.toJson({ ...g, ...patch }) });
            return (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className={label}>Rule
                  <select value={spec.type} onChange={(e) => put({ type: e.target.value })} className={`${inputClass} mt-1 font-normal`}>
                    {R.types.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select></label>
                {spec.fields.map((k) => (
                  <label key={k} className={`${label} ${r.kind === 'fs-state' && k === 'path' ? 'sm:col-span-2' : ''}`}>{R.labels[k]}
                    {k === 'construct'
                      ? <select value={g[k]} onChange={(e) => put({ [k]: e.target.value })} className={`${inputClass} mt-1 font-normal`}>{CODE_CONSTRUCTS.map((c) => <option key={c} value={c}>{c}</option>)}</select>
                      : k === 'text' && g.type === 'file-equals'
                      ? <textarea rows={2} value={g[k]} onChange={(e) => put({ [k]: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} />
                      : <input value={g[k]} inputMode={k === 'min' || k === 'max' || k === 'mode' ? 'numeric' : undefined} onChange={(e) => put({ [k]: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} />}
                  </label>
                ))}
              </div>
            );
          })()}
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
