'use client';
import Link from 'next/link';
import { useState } from 'react';
import { adminFetch } from '../useAdminApi';
import { DataTable, ErrorNote, buttonClass, ghostButtonClass, inputClass } from '../ui';
import { IMPORT_LEGEND, importBatches, importProgress, importState, importSummary, mergeImport, type ImportItem, type ImportResult, type ImportState } from '@/lib/adminUi/labs';
import { WORKSHEET_NOTE } from '@/lib/labs/importLabs';
import type { Failure } from '@/lib/adminUi/client';

const TONE: Record<ImportState['tone'], string> = { ready: 'text-sky-300', good: 'text-emerald-300', warn: 'text-amber-300', quiet: 'text-stone-400', bad: 'text-red-400' };

// Owner only (the API refuses keys). Preview writes nothing. The owner ticks the labs to import; they go to the API in calls of 5 (the server's
// limit), one after another, as DRAFT challenges in draft tracks. Nothing is published (docs/architecture/labs-import-and-preview.md).
export default function LabsImportPanel({ onImported }: { onImported: () => void }) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState<'' | 'preview' | 'apply'>('');
  const [progress, setProgress] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [course, setCourse] = useState('');

  async function preview() {
    setBusy('preview'); setFailure(null); setProgress('');
    const r = await adminFetch<ImportResult>('/import/labs', { method: 'POST', body: { apply: false } });
    setBusy('');
    if (r.ok) { setResult(r.data); setPicked(new Set()); } else setFailure(r.failure);
  }
  async function importPicked() {
    const batches = importBatches([...picked]);
    const total = batches.reduce((n, b) => n + b.length, 0);
    setBusy('apply'); setFailure(null);
    let merged = result;
    let done = 0;
    for (const batch of batches) {
      setProgress(importProgress(done, batch.length, total));
      const r = await adminFetch<ImportResult>('/import/labs', { method: 'POST', body: { apply: true, slugs: batch } });
      if (!r.ok) { setFailure(r.failure); break; }                     // what earlier calls made stays made
      merged = mergeImport(merged, r.data);
      setResult(merged);
      done += batch.length;
    }
    setBusy(''); setProgress('');
    setPicked(new Set([...picked].filter((s) => merged?.results.find((i) => i.slug === s)?.action === 'create')));
    if (done) onImported();
  }

  const courses = result ? [...new Set(result.results.map((i) => i.course))] : [];
  const rows = (result?.results ?? []).filter((i) => !course || i.course === course);
  const ready = rows.filter((i) => i.action === 'create');
  const allTicked = ready.length > 0 && ready.every((i) => picked.has(i.slug));
  const toggle = (slug: string) => setPicked((p) => { const n = new Set(p); if (n.has(slug)) n.delete(slug); else n.add(slug); return n; });
  const tickAll = () => setPicked((p) => { const n = new Set(p); for (const i of ready) { if (allTicked) n.delete(i.slug); else n.add(i.slug); } return n; });
  const worksheets = rows.some((i) => i.notes.includes(WORKSHEET_NOTE)) || rows.some((i) => i.kind === 'python' && (i.action === 'create' || i.action === 'created'));
  const otherNotes = (i: ImportItem) => i.notes.filter((n) => n !== WORKSHEET_NOTE);

  return (
    <section aria-labelledby="labs-import-title" className="mt-10 rounded-xl border border-white/10 p-4">
      <h2 id="labs-import-title" className="text-lg font-bold text-white">Labs from the courses&apos; data files</h2>
      <p className="mt-1 max-w-3xl text-sm text-stone-400">Turns the GitHub assignments in <span className="font-mono">data/learning-content.ts</span> into draft challenges. A Python assignment gets its text as the statement, its solution, and one test made by running the solution. A Git lab gets its steps as the solution and its checks as tests. Nothing is published: open each draft, add tests, check it and publish it yourself.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!!busy} className={ghostButtonClass} onClick={() => void preview()}>{busy === 'preview' ? 'Checking…' : 'Preview (changes nothing)'}</button>
        <button type="button" disabled={!!busy || picked.size === 0} className={buttonClass} onClick={() => void importPicked()}>{busy === 'apply' ? 'Importing…' : `Import selected (${picked.size})`}</button>
        {progress && <span data-testid="labs-import-progress" aria-live="polite" className="text-sm text-stone-300">{progress} (up to a minute for each 5)</span>}
      </div>
      <div className="mt-3"><ErrorNote failure={failure} /></div>
      {result && (
        <div className="mt-4 space-y-3" data-testid="labs-import-result">
          <p role="status" className="text-sm font-semibold text-white">{importSummary(result)}</p>
          <div className="flex flex-wrap items-end gap-4">
            <label className="text-xs font-semibold text-stone-300">Show course
              <select value={course} onChange={(e) => setCourse(e.target.value)} className={`${inputClass} mt-1 font-normal`}>
                <option value="">All courses</option>{courses.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
            <label className="flex items-center gap-2 pb-2 text-sm text-stone-200">
              <input type="checkbox" checked={allTicked} disabled={!ready.length || !!busy} onChange={tickAll} />Select all ready to import ({ready.length})</label>
          </div>
          {worksheets && <p role="note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">Every Python lab is a whole worksheet of several questions with one test for all of it: split it or edit the statement before publishing.</p>}
          <DataTable rows={rows} rowKey={(i) => i.slug} empty="The data files have no assignments to import."
            columns={[
              { header: 'Pick', cell: (i) => (i.action === 'create'
                ? <input type="checkbox" aria-label={`Import ${i.title} (${i.slug})`} checked={picked.has(i.slug)} disabled={!!busy} onChange={() => toggle(i.slug)} />
                : null) },
              { header: 'Assignment', cell: (i) => <span>{i.action === 'created' || i.action === 'exists'
                ? <Link href={`/admin/labs/${i.slug}`} className="font-semibold text-amber-400 hover:text-amber-300">{i.title}</Link>
                : <span className="font-semibold text-white">{i.title}</span>}<span className="block font-mono text-xs text-stone-500">{i.slug}</span></span> },
              { header: 'Course', cell: (i) => <span className="font-mono text-xs">{i.course}</span> },
              { header: 'Kind', cell: (i) => i.kind },
              { header: 'State', cell: (i) => { const st = importState(i); return <span><span className={`font-semibold ${TONE[st.tone]}`}>{st.label}</span><span className="block text-xs text-stone-500">{st.next}</span></span>; } },
              { header: 'Notes', cell: (i) => (otherNotes(i).length ? <ul className="list-disc pl-4 text-xs text-amber-200">{otherNotes(i).map((n) => <li key={n}>{n}</li>)}</ul> : '—') },
            ]} />
          <details className="rounded-lg border border-white/10 p-3 text-sm text-stone-300">
            <summary className="cursor-pointer font-semibold text-white">What the states mean</summary>
            <dl className="mt-2 space-y-2">{IMPORT_LEGEND.map((l) => <div key={l.label}><dt className="font-semibold text-stone-100">{l.label}</dt><dd className="text-xs text-stone-400">{l.meaning}</dd></div>)}</dl>
          </details>
        </div>
      )}
    </section>
  );
}
