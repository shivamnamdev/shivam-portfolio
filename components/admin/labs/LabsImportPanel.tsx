'use client';
import { useState } from 'react';
import { adminFetch } from '../useAdminApi';
import { DataTable, ErrorNote, buttonClass, ghostButtonClass } from '../ui';
import { IMPORT_ACTION_TEXT, importSummary, type ImportResult } from '@/lib/adminUi/labs';
import type { Failure } from '@/lib/adminUi/client';

const ACTION_COLOUR: Record<string, string> = { create: 'text-sky-300', created: 'text-emerald-300', exists: 'text-stone-400', skipped: 'text-stone-500', failed: 'text-red-400' };

// Owner only (the API refuses keys). Preview writes nothing; each import makes at most 5 DRAFT challenges (and their draft tracks), never publishes.
export default function LabsImportPanel({ onImported }: { onImported: () => void }) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState<'' | 'preview' | 'apply'>('');

  async function run(apply: boolean) {
    setBusy(apply ? 'apply' : 'preview'); setFailure(null);
    const r = await adminFetch<ImportResult>('/import/labs', { method: 'POST', body: { apply } });
    setBusy('');
    if (r.ok) { setResult(r.data); if (apply) onImported(); } else setFailure(r.failure);
  }
  const canApply = !!result && result.results.some((i) => i.action === 'create');
  return (
    <section aria-labelledby="labs-import-title" className="mt-10 rounded-xl border border-white/10 p-4">
      <h2 id="labs-import-title" className="text-lg font-bold text-white">Labs from the courses&apos; data files</h2>
      <p className="mt-1 max-w-3xl text-sm text-stone-400">Turns the GitHub assignments in <span className="font-mono">data/learning-content.ts</span> into draft challenges. A Python assignment gets its text as the statement, its solution, and one test made by running the solution. A Git lab gets its steps as the solution and its checks as tests. Nothing is published: open each draft, add tests, check it and publish it yourself.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} className={ghostButtonClass} onClick={() => void run(false)}>{busy === 'preview' ? 'Checking…' : 'Preview (changes nothing)'}</button>
        <button type="button" disabled={!!busy || !canApply} className={buttonClass} onClick={() => void run(true)}>{busy === 'apply' ? 'Importing… (up to a minute)' : 'Import the next 5'}</button>
      </div>
      <div className="mt-3"><ErrorNote failure={failure} /></div>
      {result && (
        <div className="mt-4" data-testid="labs-import-result">
          <p role="status" className="mb-2 text-sm font-semibold text-white">{importSummary(result)}</p>
          <DataTable rows={result.results} rowKey={(i) => i.slug} empty="The data files have no assignments to import."
            columns={[
              { header: 'Assignment', cell: (i) => <span><span className="font-semibold text-white">{i.title}</span><span className="block font-mono text-xs text-stone-500">{i.slug}</span></span> },
              { header: 'Course', cell: (i) => <span className="font-mono text-xs">{i.course}</span> },
              { header: 'Kind', cell: (i) => i.kind },
              { header: 'Result', cell: (i) => <span className={i.action === 'created' && i.passes === false ? 'text-amber-300' : ACTION_COLOUR[i.action]}>{IMPORT_ACTION_TEXT[i.action]}{i.action === 'created' && i.passes !== undefined ? (i.passes ? ', solution passes' : ', solution does NOT pass yet') : ''}</span> },
              { header: 'Notes', cell: (i) => (i.notes.length ? <ul className="list-disc pl-4 text-xs text-amber-200">{i.notes.map((n) => <li key={n}>{n}</li>)}</ul> : '—') },
            ]} />
        </div>
      )}
    </section>
  );
}
