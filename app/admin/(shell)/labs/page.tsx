'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { adminFetch, useAdminList } from '@/components/admin/useAdminApi';
import LifecycleBar from '@/components/admin/LifecycleBar';
import LabsImportPanel from '@/components/admin/labs/LabsImportPanel';
import { DataTable, ErrorNote, PageHeader, Spinner, StatusBadge, buttonClass, ghostButtonClass, inputClass } from '@/components/admin/ui';
import { DIFFICULTY_LABEL, KIND_LABEL, emptyTrackForm, starterTemplate, trackChallengesNote, publishCheckText, trackBody, trackProblems, trackToForm, type ChallengeView, type TrackForm, type TrackView } from '@/lib/adminUi/labs';
import { ifMatchHeader, queryString, type Failure } from '@/lib/adminUi/client';
import { isSlug, slugify } from '@/lib/adminUi/forms';
import type { LabKind } from '@/lib/labs/types';

const label = 'text-xs font-semibold text-stone-400';

function TrackFields({ form, onChange, creating }: { form: TrackForm; onChange: (f: TrackForm) => void; creating: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={label}>Title<input value={form.title} maxLength={120} onChange={(e) => onChange({ ...form, title: e.target.value, ...(creating && (!form.slug || form.slug === slugify(form.title)) ? { slug: slugify(e.target.value) } : {}) })} className={`${inputClass} mt-1 font-normal`} /></label>
      {creating && <label className={label}>Slug (address, cannot change later)<input value={form.slug} maxLength={100} onChange={(e) => onChange({ ...form, slug: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>}
      {creating && <label className={label}>Kind of lab (cannot change later)
        <select value={form.kind} onChange={(e) => onChange({ ...form, kind: e.target.value as LabKind })} className={`${inputClass} mt-1 font-normal`}>{(Object.keys(KIND_LABEL) as LabKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>}
      <label className={label}>Course it belongs to (slug, optional)<input value={form.courseSlug} maxLength={100} onChange={(e) => onChange({ ...form, courseSlug: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
      <label className={label}>Order in the Labs list<input value={form.order} inputMode="numeric" onChange={(e) => onChange({ ...form, order: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
      <label className={`${label} sm:col-span-2`}>Description<textarea rows={2} value={form.description} maxLength={1000} onChange={(e) => onChange({ ...form, description: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
    </div>
  );
}

function TrackPanel({ track, onChanged }: { track: TrackView; onChanged: (t: TrackView) => void }) {
  const router = useRouter();
  const [form, setForm] = useState<TrackForm>(trackToForm(track));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saved, setSaved] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const challenges = useAdminList<ChallengeView>(`/labs/challenges${queryString({ limit: 100, trackSlug: track.slug })}`);
  useEffect(() => { setForm(trackToForm(track)); setSaved(false); setFailure(null); }, [track]);
  const problems = trackProblems(form, false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = trackBody(form, false, track);
    if (!Object.keys(body).length) { setFailure({ status: 400, code: 'nothing', message: 'Nothing has changed' }); return; }
    setBusy(true); setFailure(null); setSaved(false);
    const r = await adminFetch<TrackView>(`/labs/tracks/${encodeURIComponent(track.slug)}`, { method: 'PATCH', body, headers: ifMatchHeader(track.version) });
    setBusy(false);
    if (r.ok) { onChanged(r.data); setSaved(true); } else setFailure(r.failure);
  }
  async function createChallenge(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setFailure(null);
    const r = await adminFetch<ChallengeView>('/labs/challenges', { method: 'POST', body: { slug: newSlug.trim(), trackSlug: track.slug, ...starterTemplate(track.kind, newTitle.trim()) } });
    setBusy(false);
    if (r.ok) router.push(`/admin/labs/${r.data.slug}`); else setFailure(r.failure);
  }
  const sorted = [...challenges.items].sort((a, b) => a.draft.order - b.draft.order || a.slug.localeCompare(b.slug));
  return (
    <section aria-label={`Track ${track.slug}`} className="mt-6 space-y-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-white">{track.title} <span className="text-sm font-normal text-stone-400">({KIND_LABEL[track.kind]}, version {track.version})</span></h2>
        <LifecycleBar<TrackView> kind="labs/tracks" slug={track.slug} status={track.status} onChanged={onChanged} allowed={['publish', 'archive', 'restore']} />
      </div>
      {(() => { const n = !challenges.loading && trackChallengesNote(track.status, challenges.items.filter((x) => x.status === 'published').length); return n && <p role="note" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{n}</p>; })()}
      <form onSubmit={save} aria-label="Edit track" className="space-y-3">
        <TrackFields form={form} onChange={(f) => { setForm(f); setSaved(false); }} creating={false} />
        {problems.length > 0 && <ul role="alert" className="list-disc rounded-lg bg-amber-500/10 p-3 pl-7 text-xs text-amber-200">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={busy || problems.length > 0} className={ghostButtonClass}>{busy ? 'Saving…' : 'Save track'}</button>
          {saved && <span role="status" className="text-sm text-emerald-300">Saved</span>}
        </div>
      </form>

      <div>
        <h3 className="mb-2 text-sm font-bold text-white">Challenges</h3>
        <ErrorNote failure={challenges.failure} />
        {challenges.loading && !challenges.items.length ? <Spinner /> : (
          <DataTable rows={sorted} rowKey={(c) => c.slug} empty="No challenges yet. Add the first one below."
            columns={[
              { header: 'Order', cell: (c) => c.draft.order },
              { header: 'Challenge', cell: (c) => <Link href={`/admin/labs/${c.slug}`} className="font-semibold text-amber-400 hover:text-amber-300">{c.title}</Link> },
              { header: 'Status', cell: (c) => <span className="flex flex-wrap items-center gap-1"><StatusBadge value={c.status} />{c.hasUnpublishedChanges && c.published && <span className="text-xs text-amber-300">unpublished changes</span>}{(() => { const w = c.status !== 'draft' && publishCheckText(c.publishCheck); return w && <span data-testid="publish-check-mark" title={w.text} className="text-xs font-semibold text-red-300">{w.mark}</span>; })()}</span> },
              { header: 'Level', cell: (c) => DIFFICULTY_LABEL[c.draft.difficulty] },
              { header: 'Tests', cell: (c) => `${c.draft.checks.length} (${c.draft.checks.filter((k) => k.visibility === 'hidden').length} hidden)` },
              { header: 'Open', cell: (c) => (c.published?.open ? <span className="text-emerald-300">Open to everyone</span> : c.draft.open ? <span className="text-stone-400">open (draft)</span> : '') },
            ]} />
        )}
      </div>

      <form onSubmit={createChallenge} aria-label="New challenge" className="flex flex-wrap items-end gap-3">
        <label className={label}>New challenge title<input value={newTitle} maxLength={120} onChange={(e) => { if (!newSlug || newSlug === slugify(newTitle)) setNewSlug(slugify(e.target.value)); setNewTitle(e.target.value); }} className={`${inputClass} mt-1 font-normal`} /></label>
        <label className={label}>Slug<input value={newSlug} maxLength={100} onChange={(e) => setNewSlug(e.target.value)} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
        <button type="submit" disabled={busy || !newTitle.trim() || !isSlug(newSlug.trim())} className={buttonClass}>Create challenge</button>
        <p className="w-full text-xs text-stone-500">It starts as a draft with a small working example and its solution, so you can edit from there.</p>
      </form>
      <ErrorNote failure={failure} />
    </section>
  );
}

export default function LabsPage() {
  const [status, setStatus] = useState('');
  const tracks = useAdminList<TrackView>(`/labs/tracks${queryString({ limit: 100, status })}`);
  const [selected, setSelected] = useState<TrackView | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<TrackForm>(emptyTrackForm);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const problems = trackProblems(form, true);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setFailure(null);
    const r = await adminFetch<TrackView>('/labs/tracks', { method: 'POST', body: trackBody(form, true) });
    setBusy(false);
    if (r.ok) { setSelected(r.data); setOpen(false); setForm(emptyTrackForm()); void tracks.reload(); } else setFailure(r.failure);
  }
  const sorted = [...tracks.items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.slug.localeCompare(b.slug));

  return (
    <div>
      <PageHeader title="Labs" subtitle="Practice tracks (Python, Git, Linux) and their challenges. Learners practise published challenges on /labs." actions={<>
        <a href="/preview/labs" target="_blank" rel="noopener" className={ghostButtonClass}>Preview Labs as a learner</a>
        <button type="button" className={open ? buttonClass : ghostButtonClass} aria-expanded={open} onClick={() => { setOpen(!open); setFailure(null); }}>New track</button></>} />
      {open && (
        <form onSubmit={create} aria-label="New track" className="mb-6 space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <TrackFields form={form} onChange={setForm} creating />
          {problems.length > 0 && form.title && <ul role="alert" className="list-disc rounded-lg bg-amber-500/10 p-3 pl-7 text-xs text-amber-200">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <ErrorNote failure={failure} />
          <button type="submit" disabled={busy || problems.length > 0} className={buttonClass}>{busy ? 'Creating…' : 'Create draft track'}</button>
        </form>
      )}
      <label className={`${label} mb-3 block max-w-xs`}>Status
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} mt-1 font-normal`}><option value="">All</option>{['draft', 'published', 'archived'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      <ErrorNote failure={tracks.failure} />
      {tracks.loading && !tracks.items.length ? <Spinner /> : (
        <DataTable rows={sorted} rowKey={(t) => t.slug} empty="No tracks yet. Create the first one with New track."
          columns={[
            { header: 'Track', cell: (t) => <button type="button" onClick={() => setSelected(t)} aria-pressed={selected?.slug === t.slug} className="font-semibold text-amber-400 hover:text-amber-300">{t.title}</button> },
            { header: 'Kind', cell: (t) => KIND_LABEL[t.kind] },
            { header: 'Status', cell: (t) => <StatusBadge value={t.status} /> },
            { header: 'Course', cell: (t) => <span className="font-mono text-xs">{t.courseSlug ?? ''}</span> },
            { header: 'Order', cell: (t) => t.order ?? 0 },
          ]} />
      )}
      {selected && <TrackPanel key={selected.slug} track={selected} onChanged={(t) => { setSelected(t); void tracks.reload(); }} />}
      <LabsImportPanel onImported={() => void tracks.reload()} />
    </div>
  );
}
