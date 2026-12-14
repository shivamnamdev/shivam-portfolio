'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { adminFetch, useAdminGet } from '@/components/admin/useAdminApi';
import ChecksTable from '@/components/admin/labs/ChecksTable';
import LearnerPreview from '@/components/admin/labs/LearnerPreview';
import RepoBuilder from '@/components/admin/labs/RepoBuilder';
import TreeBuilder from '@/components/admin/labs/TreeBuilder';
import { ConfirmDialog, ErrorNote, PageHeader, Spinner, StatusBadge, buttonClass, ghostButtonClass, inputClass } from '@/components/admin/ui';
import FilesEditor from '@/components/admin/labs/FilesEditor';
import { rowsToFiles, DIFFICULTY_LABEL, EMPTY_FOLDER_REPO, KIND_LABEL, NEW_LINUX_START, NEW_PROJECT_REPO, parseLinuxStart, parseRepoJson, challengeChanges, challengeProblems, challengeToForm, challengeTrackNote, formToBody, publishCheckText, fillExpected, fillRunChecks, fillSummary, type ChallengeForm, type ChallengeView, type TrackView, type VerifyView } from '@/lib/adminUi/labs';
import { ifMatchHeader, type Failure } from '@/lib/adminUi/client';
import { runSamples } from '@/lib/labs/browserRun';
import type { Difficulty } from '@/lib/labs/types';

const label = 'block text-xs font-semibold text-stone-400';
type Pending = 'publish' | 'discard' | 'archive' | 'restore' | 'delete' | null;
const CONFIRM: Record<Exclude<Pending, null>, { title: string; body: string; label: string; danger?: boolean }> = {
  publish: { title: 'Publish this challenge?', body: 'Your solution is run against every test and the result is shown here; the challenge is published either way. Learners see the published copy.', label: 'Publish' },
  discard: { title: 'Discard the unpublished changes?', body: 'The draft goes back to the published copy. Your unpublished edits are lost.', label: 'Discard changes', danger: true },
  archive: { title: 'Archive this challenge?', body: 'It is hidden from learners and lists. You can restore it later.', label: 'Archive', danger: true },
  restore: { title: 'Restore this challenge?', body: 'It comes back as a draft.', label: 'Restore' },
  delete: { title: 'Delete this challenge?', body: 'It is removed for good. Archive it instead if you may need it again.', label: 'Delete', danger: true },
};

export default function ChallengeEditorPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const loaded = useAdminGet<ChallengeView>(`/labs/challenges/${encodeURIComponent(slug)}`);
  const [c, setC] = useState<ChallengeView | null>(null);
  const [form, setForm] = useState<ChallengeForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [builderKey, setBuilderKey] = useState(0);
  const [solutionKey, setSolutionKey] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const [fillNote, setFillNote] = useState<string | null>(null);
  const [verify, setVerify] = useState<VerifyView | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const track = useAdminGet<TrackView>(c ? `/labs/tracks/${encodeURIComponent(c.trackSlug)}` : null);   // SCP-144: say when the track hides it

  const adopt = (v: ChallengeView) => { setC(v); setForm(challengeToForm(v.draft, v.kind)); };
  useEffect(() => { if (loaded.data) adopt(loaded.data); }, [loaded.data]);

  if (loaded.loading && !c) return <Spinner />;
  if (!c || !form) return <div><ErrorNote failure={loaded.failure} /><Link href="/admin/labs" className="text-sm text-amber-400">Back to labs</Link></div>;

  const problems = challengeProblems(form, c.kind);
  const built = formToBody(form, c.kind);
  const changes = built.ok ? challengeChanges(c.draft, built.body) : null;
  const dirty = !built.ok || Object.keys(changes ?? {}).length > 0;
  const set = (patch: Partial<ChallengeForm>) => { setForm({ ...form, ...patch }); setNote(null); };
  const startRepo = (c.kind === 'git' && parseRepoJson(form.starterJson)) || NEW_PROJECT_REPO;
  const linuxStart = c.kind === 'linux' ? parseLinuxStart(form.starterJson, form.cwd) : null;
  const startFiles = linuxStart ?? NEW_LINUX_START;
  const base = `/labs/challenges/${encodeURIComponent(c.slug)}`;

  // Saves the draft when it changed; returns the stored challenge (or null on a refusal, which is shown).
  async function saveIfNeeded(): Promise<ChallengeView | null> {
    if (!c) return null;
    if (!built.ok) { setFailure({ status: 400, code: 'json', message: built.message }); return null; }
    if (!dirty) return c;
    const r = await adminFetch<ChallengeView>(base, { method: 'PATCH', body: changes, headers: ifMatchHeader(c.version) });
    if (!r.ok) { setFailure(r.failure); return null; }
    adopt(r.data);
    return r.data;
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setFailure(null); setNote(null);
    const s = await saveIfNeeded();
    setBusy(false);
    if (s) setNote('Draft saved');
  }
  async function runSolution() {
    setBusy(true); setFailure(null); setNote(null); setVerify(null);
    const s = await saveIfNeeded();
    if (s) {
      const r = await adminFetch<VerifyView>(`${base}/verify`, { method: 'POST' });
      if (r.ok) setVerify(r.data); else setFailure(r.failure);
    }
    setBusy(false);
  }
  // Runs the solution in this browser (the learners' Run worker) and copies its answers into the tests. Nothing is saved.
  async function fill() {
    if (!form) return;
    if (!form.solutionCode.trim()) { setFillNote('Write the solution code first.'); return; }
    setFilling(true); setFillNote(null); setNote(null);
    const checks = fillRunChecks(form.checks);
    const r = checks.length ? await runSamples(form.solutionCode, checks, rowsToFiles(form.starterFiles)) : { status: 'ok' as const, results: [] };
    setFilling(false);
    if (r.status !== 'ok') { setFillNote(r.status === 'timeout' ? 'Your solution took too long, so nothing was changed.' : `${r.message}. Nothing was changed.`); return; }
    const done = fillExpected(form.checks, r.results);
    setForm((now) => now && { ...now, checks: fillExpected(now.checks, r.results).rows });
    setFillNote(fillSummary(done));
  }
  async function act() {
    if (!pending || !c) return;
    setBusy(true); setFailure(null); setNote(null);
    const r = pending === 'delete' ? await adminFetch(base, { method: 'DELETE' })
      : await adminFetch<ChallengeView>(`${base}/${pending}`, { method: 'POST', ...(pending === 'discard' ? { headers: ifMatchHeader(c.version) } : {}) });
    setBusy(false);
    const done = pending; setPending(null);
    if (!r.ok) { setFailure(r.failure); return; }
    if (done === 'delete') { router.push('/admin/labs'); return; }
    adopt(r.data as ChallengeView);
    setNote(done === 'publish' ? 'Published' : done === 'discard' ? 'Changes discarded' : done === 'archive' ? 'Archived' : 'Restored');
  }
  const hintsShown = form.hints.length ? form.hints : [];

  return (
    <div>
      <p className="mb-2 text-sm"><Link href="/admin/labs" className="text-amber-400 hover:text-amber-300">Labs</Link> / <span className="font-mono text-stone-400">{c.trackSlug}</span> / <span className="font-mono text-stone-400">{c.slug}</span></p>
      <PageHeader title={c.title} subtitle={`${KIND_LABEL[c.kind]} challenge · version ${c.version}${c.publishedAt ? ` · published ${c.publishedAt.slice(0, 10)}` : ' · never published'}`} />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <StatusBadge value={c.status} />
        {c.published && c.hasUnpublishedChanges && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Saved draft differs from the published copy</span>}
        {dirty && <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-stone-300">Unsaved edits on this page</span>}
        <a href={`/preview/labs/${encodeURIComponent(c.trackSlug)}/${encodeURIComponent(c.slug)}`} target="_blank" rel="noopener" title={dirty ? 'Shows the saved draft: save your edits first' : undefined} className="ml-auto text-sm font-semibold text-amber-400 hover:text-amber-300">Open as learner</a>
      </div>
      {(() => { const w = c.status !== 'draft' && publishCheckText(c.publishCheck); return w && <p role="alert" data-testid="publish-check" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{w.text}</p>; })()}
      {(() => { const t = challengeTrackNote(track.data?.status, c.trackSlug, c.status); return t && <p role="note" className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{t} <Link href="/admin/labs" className="font-semibold underline">Go to Labs</Link></p>; })()}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={save} aria-label="Edit challenge" className="space-y-6">
          <section aria-label="About" className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
            <label className={`${label} sm:col-span-2`}>Title<input value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <label className={label}>Difficulty<select value={form.difficulty} onChange={(e) => set({ difficulty: e.target.value as Difficulty })} className={`${inputClass} mt-1 font-normal`}>{(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}</select></label>
            <label className={label}>Points<input value={form.points} inputMode="numeric" onChange={(e) => set({ points: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <label className={label}>Tags (comma separated)<input value={form.tags} placeholder="loops, strings" onChange={(e) => set({ tags: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <label className={label}>Order in the track<input value={form.order} inputMode="numeric" onChange={(e) => set({ order: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <p className="text-xs text-stone-500 sm:col-span-2">Every published challenge is open to everyone. Learners open its solution after their own submission: 2 free per track, then for points.</p>
          </section>

          <section aria-label="Question" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <label className={label}>Question (plain text; code in `backticks` or ``` blocks)<textarea rows={8} value={form.statementMd} onChange={(e) => set({ statementMd: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            <label className={label}>Constraints (optional)<textarea rows={2} value={form.constraintsMd} onChange={(e) => set({ constraintsMd: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
          </section>

          <section aria-label="Starter" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-sm font-bold text-white">What the learner starts with</h2>
            {c.kind === 'python' ? (<>
              <label className={label}>Starter code<textarea rows={6} value={form.starterCode} onChange={(e) => set({ starterCode: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} spellCheck={false} /></label>
              <label className={label}>Example input for the Run box (optional)<textarea rows={2} value={form.stdinSample} onChange={(e) => set({ stdinSample: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
              <div>
                <h3 className="text-xs font-semibold text-stone-400">Starting files (optional)</h3>
                <p className="mb-2 text-xs text-stone-500">Shown to learners beside main.py, read only. Every Run and every test begins with them in the working folder, so the program can open("data.txt"). Do not put the answer in a file.</p>
                <FilesEditor label="Starting files" rows={form.starterFiles} onChange={(starterFiles) => set({ starterFiles })} />
              </div>
            </>) : (<>
              {c.kind === 'git' ? (<>
                {/* keyed on the saved JSON, so a new starting repository restarts the solution recorder below from it */}
                <RepoBuilder key={`start-${builderKey}`} mode="start" start={startRepo} fresh={NEW_PROJECT_REPO} empty={EMPTY_FOLDER_REPO}
                  onUse={({ repo }) => { set({ starterJson: JSON.stringify(repo, null, 2) }); setSolutionKey((k) => k + 1); }} />
                {!parseRepoJson(form.starterJson) && <p role="alert" className="text-xs text-red-400">The starting repository below is not valid. Build one above or fix the JSON.</p>}
                <details className="text-xs text-stone-400"><summary className="cursor-pointer">Starting repository as JSON (advanced)</summary>
                  <textarea aria-label="Starting repository JSON" rows={10} value={form.starterJson} onChange={(e) => set({ starterJson: e.target.value })} onBlur={() => setBuilderKey((k) => k + 1)} className={`${inputClass} mt-2 font-mono font-normal`} spellCheck={false} />
                </details>
              </>) : (<>
                {/* keyed like the repository builder: new starting files restart the solution recorder below from them */}
                <TreeBuilder key={`start-${builderKey}`} mode="start" start={startFiles} fresh={NEW_LINUX_START}
                  onUse={({ starter }) => { set({ starterJson: JSON.stringify(starter.tree, null, 2), cwd: starter.cwd }); setSolutionKey((k) => k + 1); }} />
                {!linuxStart && <p role="alert" className="text-xs text-red-400">The starting files below are not valid, or the starting folder is not a folder in them. Build them above or fix the JSON.</p>}
                <details className="text-xs text-stone-400"><summary className="cursor-pointer">Starting files as JSON (advanced)</summary>
                  <textarea aria-label="Starting files JSON" rows={10} value={form.starterJson} onChange={(e) => set({ starterJson: e.target.value })} onBlur={() => setBuilderKey((k) => k + 1)} className={`${inputClass} mt-2 font-mono font-normal`} spellCheck={false} />
                  <label className={`${label} mt-2`}>Starting folder<input value={form.cwd} onChange={(e) => set({ cwd: e.target.value })} onBlur={() => setBuilderKey((k) => k + 1)} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
                </details>
              </>)}
            </>)}
          </section>

          <section aria-label="Tests" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-sm font-bold text-white">Tests</h2>
            <fieldset disabled={filling}><ChecksTable kind={c.kind} rows={form.checks} onChange={(checks) => { set({ checks }); setFillNote(null); }} /></fieldset>
            {c.kind === 'python' && (<>
              <button type="button" className={ghostButtonClass} disabled={filling || busy} onClick={fill}>{filling ? 'Running your solution…' : 'Fill expected output from my solution'}</button>
              {fillNote && <p role="status" data-testid="fill-note" className="text-sm text-stone-200">{fillNote}</p>}
            </>)}
          </section>

          <section aria-label="Hints" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-sm font-bold text-white">Hints <span className="font-normal text-stone-500">(learners open them one at a time, up to 5)</span></h2>
            {hintsShown.map((h, i) => (
              <div key={i} className="flex items-start gap-2">
                <textarea rows={2} aria-label={`Hint ${i + 1}`} value={h} maxLength={500} onChange={(e) => set({ hints: form.hints.map((x, j) => (j === i ? e.target.value : x)) })} className={`${inputClass} font-normal`} />
                <button type="button" className={ghostButtonClass} onClick={() => set({ hints: form.hints.filter((_, j) => j !== i) })} aria-label={`Remove hint ${i + 1}`}>Remove</button>
              </div>
            ))}
            <button type="button" className={ghostButtonClass} disabled={form.hints.length >= 5} onClick={() => set({ hints: [...form.hints, ''] })}>Add hint</button>
          </section>

          <section aria-label="Solution" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="text-sm font-bold text-white">Solution <span className="font-normal text-stone-500">(run against every test before publishing; learners see it after their first submission)</span></h2>
            {c.kind === 'python'
              ? <label className={label}>Solution code<textarea rows={8} value={form.solutionCode} onChange={(e) => set({ solutionCode: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} spellCheck={false} /></label>
              : <>
                  {c.kind === 'git' && <RepoBuilder key={`solution-${solutionKey}`} mode="solution" start={startRepo} onUse={({ commands }) => set({ solutionCommands: commands.join('\n') })} />}
                  {c.kind === 'linux' && <TreeBuilder key={`solution-${solutionKey}`} mode="solution" start={startFiles} onUse={({ commands }) => set({ solutionCommands: commands.join('\n') })} />}
                  <label className={label}>Solution commands (one per line)<textarea rows={4} value={form.solutionCommands} onChange={(e) => set({ solutionCommands: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} spellCheck={false} /></label>
                </>}
            <label className={label}>Explanation (optional)<textarea rows={3} value={form.explanationMd} onChange={(e) => set({ explanationMd: e.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>
            {c.kind === 'python' && <label className={label}>Time limit in milliseconds (optional, up to 20,000)<input value={form.timeLimitMs} inputMode="numeric" onChange={(e) => set({ timeLimitMs: e.target.value })} className={`${inputClass} mt-1 max-w-xs font-normal`} /></label>}
          </section>

          {problems.length > 0 && <ul role="alert" className="list-disc rounded-lg bg-amber-500/10 p-3 pl-7 text-xs text-amber-200">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <ErrorNote failure={failure} />
          {note && <p role="status" className="text-sm text-emerald-300">{note}</p>}
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-white/10 bg-black/80 py-3 backdrop-blur">
            <button type="submit" disabled={busy || problems.length > 0 || !dirty} className={ghostButtonClass}>{busy ? 'Working…' : 'Save draft'}</button>
            <button type="button" disabled={busy || problems.length > 0} onClick={runSolution} className={ghostButtonClass}>Run my solution against the tests</button>
            <button type="button" disabled={busy || dirty || c.status === 'archived' || (!!c.published && !c.hasUnpublishedChanges)} title={dirty ? 'Save the draft first' : undefined} onClick={() => setPending('publish')} className={buttonClass}>Publish</button>
            {c.published && c.hasUnpublishedChanges && <button type="button" disabled={busy || dirty} onClick={() => setPending('discard')} className={ghostButtonClass}>Discard changes</button>}
            {c.status !== 'archived' ? <button type="button" disabled={busy} onClick={() => setPending('archive')} className={ghostButtonClass}>Archive</button>
              : <button type="button" disabled={busy} onClick={() => setPending('restore')} className={ghostButtonClass}>Restore</button>}
            <button type="button" disabled={busy || c.status === 'published'} title={c.status === 'published' ? 'Archive it first' : undefined} onClick={() => setPending('delete')} className={ghostButtonClass}>Delete</button>
          </div>
        </form>

        <aside className="space-y-6">
          <section aria-label="Results" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="mb-2 text-sm font-bold text-white">Your solution against the tests</h2>
            {!verify ? <p className="text-sm text-stone-400">Press &quot;Run my solution against the tests&quot; to check every test.</p> : (
              <div data-testid="verify-results" className="space-y-2">
                <p className={`text-sm font-bold ${verify.allPassed ? 'text-emerald-300' : 'text-red-300'}`}>{verify.passed} of {verify.total} tests pass{verify.allPassed ? ', ready to publish' : ''}</p>
                <ul className="space-y-2">
                  {verify.results.map((r) => (
                    <li key={r.id} className={`rounded-lg border p-2 text-xs ${r.pass ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
                      <p className="font-semibold text-stone-100">{r.pass ? 'Pass' : 'Fail'}: {r.name} <span className="font-normal text-stone-500">({r.visibility})</span></p>
                      {!r.pass && r.actual !== undefined && <pre className="mt-1 whitespace-pre-wrap font-mono text-stone-300">Got: {r.actual || '(nothing printed)'}</pre>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <section aria-label="Learner preview" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h2 className="mb-1 text-sm font-bold text-white">Try as learner</h2>
            <p className="mb-3 text-xs text-stone-500">What a learner receives for the form as it is now: hidden answers, hint text and the solution are left out. Published challenges are practised on /labs.</p>
            {built.ok ? <LearnerPreview slug={c.slug} trackSlug={c.trackSlug} kind={c.kind} body={built.body} /> : <p className="text-sm text-amber-200">{built.message}</p>}
          </section>
        </aside>
      </div>
      {pending && <ConfirmDialog title={CONFIRM[pending].title} danger={CONFIRM[pending].danger} busy={busy} confirmLabel={CONFIRM[pending].label} onCancel={() => setPending(null)} onConfirm={act} body={<p>{CONFIRM[pending].body}</p>} />}
    </div>
  );
}
