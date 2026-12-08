'use client';
// /labs/{track}/{slug}: one challenge, HackerRank style (docs/architecture/open-labs.md sections 3, 3a, 15 and 16).
// Left: statement, samples, hints (one at a time), solution (after a saved submission), history. Right: the workspace of the lab's kind
// (Python: editor; Git: terminal, commit graph and files; Linux: terminal and file tree), Run (browser, samples) and Submit (server, every test).
// Phone: Problem, Code and Results tabs. Guests on the open question get the sign-in dialog when they move on.
// `preview` (the admin's learner preview at /preview/labs/{track}/{slug}, docs/architecture/labs-import-and-preview.md section 4): the DRAFT,
// read with ?draft=1; Run works in the browser; Submit, hints and the solution are off and nothing is sent or saved; the code is kept apart.
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import Navbar from '@/components/Navbar';
import Statement from '@/components/labs/Statement';
import ResultsList, { type ResultRow } from '@/components/labs/ResultsList';
import SignInDialog from '@/components/labs/SignInDialog';
import { useGuestClaim } from '@/components/labs/useGuestClaim';
import Terminal, { type TermLine } from '@/components/labs/Terminal';
import RepoGraph from '@/components/labs/RepoGraph';
import FileTree from '@/components/labs/FileTree';
import { keepGuest, nextChallengeSlug, type CatalogTrack } from '@/lib/labs/learner';
import type { LearnerChallenge } from '@/lib/labs/learnerView';
import { repoState } from '@/lib/labs/gitSim';
import { gradeCommandLab } from '@/lib/labs/gradeCommands';
import { PLACEHOLDER, isCommandKind, promptFor, replayCommands, runCommand, startCommandLab, type CommandState } from '@/lib/labs/commandLab';
import { describeCheck } from '@/lib/labs/describe';
import type { Check, PythonCheck, PythonStarter } from '@/lib/labs/types';

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false, loading: () => <div className="p-4 text-sm text-stone-500">Loading the editor…</div> });

type Preview = { status: string; live: boolean; note: string | null };
type Challenge = LearnerChallenge & { preview?: Preview; history: { passed: number; total: number; score: number; hintsUsed: number; at: string }[] };
type SubmitData = { results: ResultRow[]; passed: number; total: number; score: number; allPassed: boolean; saved: boolean; canViewSolution: boolean };
type Tab = 'problem' | 'code' | 'results';
const DIFF: Record<string, string> = { easy: 'text-emerald-400', medium: 'text-amber-400', hard: 'text-red-400' };
const codeKey = (slug: string, preview = false) => `labs:${preview ? 'preview:' : ''}code:${slug}`;
const cmdsKey = (slug: string, preview = false) => `labs:${preview ? 'preview:' : ''}cmds:${slug}`;

function savedCmds(slug: string, preview: boolean): string[] {
  try { const v = JSON.parse(window.localStorage.getItem(cmdsKey(slug, preview)) || '[]'); return Array.isArray(v) && v.every((c) => typeof c === 'string') ? v.slice(0, 200) : []; } catch { return []; }
}

export default function LabChallenge({ preview = false }: { preview?: boolean }) {
  const { track: trackSlug, slug } = useParams<{ track: string; slug: string }>();
  const router = useRouter();
  const { isSignedIn } = useUser();
  const [ch, setCh] = useState<Challenge | null>(null);
  const [locked, setLocked] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [track, setTrack] = useState<CatalogTrack | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [run, setRun] = useState<ResultRow[] | null>(null);
  const [submit, setSubmit] = useState<SubmitData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [solution, setSolution] = useState<{ code?: string; commands?: string[]; explanationMd?: string } | null>(null);
  const [cmds, setCmds] = useState<string[]>([]);
  const [term, setTerm] = useState<TermLine[]>([]);
  const [sim, setSim] = useState<CommandState | null>(null);
  const [view, setView] = useState<'graph' | 'files'>('graph');
  const [tab, setTab] = useState<Tab>('problem');
  const [dialog, setDialog] = useState(false);
  const pendingNext = useRef(false);
  const termLoaded = useRef(false);
  const started = useRef(Date.now());

  const load = useCallback(() => {
    fetch(`/api/labs/challenges/${encodeURIComponent(slug)}${preview ? '?draft=1' : ''}`).then(async (r) => {
      const j = await r.json().catch(() => null);
      if (r.status === 401 && j?.locked) { setLocked(j.title ?? 'This challenge'); setCh(null); return; }
      if (!r.ok || !j?.success) { setMissing(true); return; }
      setLocked(null);
      setCh(j.data);
      if (isCommandKind(j.data.kind)) {
        if (!termLoaded.current) {   // once per page: a reload after sign-in keeps the learner's terminal
          termLoaded.current = true;
          const saved = savedCmds(slug, preview);
          const r = replayCommands(j.data.kind, j.data.starter, saved);
          setSim(r.state); setCmds(saved); setTerm(r.lines);
        }
      } else setCode((prev) => prev || window.localStorage.getItem(codeKey(slug, preview)) || (j.data.starter as PythonStarter).code);
    }).catch(() => setMissing(true));
  }, [slug, preview]);
  useEffect(load, [load, isSignedIn]);
  useEffect(() => {
    if (preview) return;                                 // no Next question in the preview
    fetch('/api/labs/tracks').then((r) => r.json()).then((j) => setTrack((j?.data as CatalogTrack[] | undefined)?.find((t) => t.slug === trackSlug) ?? null)).catch(() => {});
  }, [trackSlug, isSignedIn, preview]);

  const next = track ? nextChallengeSlug(track, slug) : null;
  const goNext = useCallback(() => { if (next) router.push(`/labs/${trackSlug}/${next}`); else router.push('/labs'); }, [next, router, trackSlug]);
  const claimed = useGuestClaim(useCallback(() => { load(); if (pendingNext.current) { pendingNext.current = false; setDialog(false); goNext(); } }, [load, goNext]), !preview);

  const onCommand = (c: string) => {
    if (!sim) return;
    if (c.trim() === 'clear') { setTerm([]); return; }   // clears the screen only; the log and the files stay
    if (cmds.length >= 200) { setTerm((t) => [...t, { cmd: c, output: 'This lab keeps at most 200 commands. Use Reset to start again.', ok: false, prompt: promptFor(sim) }]); return; }
    const r = runCommand(sim, c);
    const nextCmds = [...cmds, c];
    setSim(r.state); setCmds(nextCmds); setTerm((t) => [...t, r.line]);
    try { window.localStorage.setItem(cmdsKey(slug, preview), JSON.stringify(nextCmds)); } catch { /* storage blocked */ }
  };

  const onCode = (v: string | undefined) => { const t = v ?? ''; setCode(t); try { window.localStorage.setItem(codeKey(slug, preview), t); } catch { /* storage blocked */ } };

  const doRun = useCallback(async () => {
    if (!ch || busy) return;
    setBusy('run'); setMessage(null); setTab('results');
    if (isCommandKind(ch.kind)) {
      const graded = gradeCommandLab(ch.kind, ch.starter, ch.samples, cmds);
      setRun(ch.samples.map((c, i) => ({ id: c.id, name: c.name, visibility: 'sample', pass: graded[i].pass, actual: graded[i].actual })));
      setBusy(null);
      return;
    }
    try {
      const { runSamples } = await import('@/lib/labs/browserRun');
      const r = await runSamples(code, ch.samples as PythonCheck[]);
      if (r.status === 'timeout') setMessage('Your program ran for too long (20 seconds). Check for an endless loop.');
      else if (r.status === 'error') setMessage(r.message);
      else setRun((ch.samples as PythonCheck[]).map((c, i) => ({ id: c.id, name: c.name, visibility: 'sample', pass: r.results[i].pass, expected: c.expected, actual: r.results[i].actual })));
    } finally { setBusy(null); }
  }, [ch, busy, code, cmds]);

  const doSubmit = useCallback(async () => {
    if (!ch || busy || preview) return;                 // the preview never sends anything
    setBusy('submit'); setMessage(null); setTab('results');
    try {
      const res = await fetch(`/api/labs/challenges/${encodeURIComponent(slug)}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(isCommandKind(ch.kind) ? { commands: cmds } : { code }), hintsUsed: hints.length, durationMs: Date.now() - started.current }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.success) { setMessage(j?.error ?? 'The submission could not be graded. Try again.'); return; }
      const d = j.data as SubmitData;
      setSubmit(d);
      if (!isSignedIn) keepGuest(window.sessionStorage, { slug, trackSlug, ...(isCommandKind(ch.kind) ? { commands: cmds } : { code }), result: { passed: d.passed, total: d.total, score: d.score }, at: Date.now() });
      else if (d.saved) load();
      else setMessage('Graded, but your attempt could not be saved this time.');
    } catch { setMessage('The submission could not be sent. Check your connection.'); }
    finally { setBusy(null); }
  }, [ch, busy, preview, slug, code, cmds, hints.length, isSignedIn, trackSlug, load]);

  const onNext = () => { if (!isSignedIn) { pendingNext.current = true; setDialog(true); return; } goNext(); };
  const reset = () => {
    if (!ch) return;
    if (isCommandKind(ch.kind)) {
      setSim(startCommandLab(ch.kind, ch.starter)); setCmds([]); setTerm([]);
      try { window.localStorage.removeItem(cmdsKey(slug, preview)); } catch { /* storage blocked */ }
    } else onCode((ch.starter as PythonStarter).code);
    setRun(null); setSubmit(null); setMessage(null);
  };
  const showHint = async () => {
    if (!ch || hints.length >= ch.hintCount) return;
    const j = await fetch(`/api/labs/hint/${encodeURIComponent(slug)}/${hints.length + 1}`).then((r) => r.json()).catch(() => null);
    if (j?.success) setHints((h) => [...h, j.data.text]);
  };
  const showSolution = async () => {
    const j = await fetch(`/api/labs/solution/${encodeURIComponent(slug)}`).then((r) => r.json()).catch(() => null);
    if (j?.success) setSolution(j.data); else setMessage(j?.error ?? 'The solution could not be loaded.');
  };

  // Ctrl or Cmd+Enter runs, with Shift it submits (also inside the editor).
  const keys = useRef({ doRun, doSubmit });
  keys.current = { doRun, doSubmit };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
      e.preventDefault();
      void (e.shiftKey ? keys.current.doSubmit() : keys.current.doRun());
    };
    window.addEventListener('keydown', onKey, true);   // capture: the editor would otherwise take Ctrl+Enter
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const returnTo = `/labs/${trackSlug}/${slug}`;
  if (missing) return <Shell><p className="text-stone-300">{preview ? 'This challenge does not exist.' : 'This challenge does not exist or is not published.'} <Link href={preview ? '/preview/labs' : '/labs'} className="text-amber-400 underline">Back to Labs</Link></p></Shell>;
  if (locked) return (
    <Shell>
      <div className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-stone-950 p-6 text-center">
        <p className="text-3xl" aria-hidden>🔒</p>
        <h1 className="mt-2 text-2xl font-bold text-white">{locked}</h1>
        <p className="mt-2 text-sm text-stone-400">Sign in to open this question. It is free, and your answers and scores are saved.</p>
        <button type="button" onClick={() => setDialog(true)} className="mt-5 rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black">Sign in to continue</button>
        <p className="mt-4"><Link href="/labs" className="text-sm text-stone-400 underline">Back to Labs</Link></p>
      </div>
      <SignInDialog open={dialog} onClose={() => setDialog(false)} returnTo={returnTo} />
    </Shell>
  );
  if (!ch) return <Shell><p className="text-stone-500">Loading the challenge…</p></Shell>;

  const samples = ch.samples;
  const isCmd = isCommandKind(ch.kind);
  const tabBtn = (t: Tab, label: string) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
      className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold ${tab === t ? 'bg-amber-500 text-black' : 'text-stone-300'}`}>{label}</button>
  );

  return (
    <div className="flex min-h-screen flex-col bg-black">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-grow px-3 pb-10 pt-24 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-xs text-stone-500">{preview ? <Link href="/preview/labs" className="hover:text-white">Labs preview</Link> : <Link href="/labs" className="hover:text-white">Labs</Link>} / <span>{track?.title ?? trackSlug}</span></nav>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">{ch.title}</h1>
          <span className={`text-xs font-semibold capitalize ${DIFF[ch.difficulty] ?? ''}`}>{ch.difficulty}</span>
          <span className="text-xs text-stone-400">{ch.points} points</span>
          {ch.open && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-400">Free to try</span>}
        </div>
        {preview && (
          <div role="note" data-testid="lab-preview-banner" className="mt-3 rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-100">
            <p><span className="font-bold">Learner preview of the draft</span> ({ch.preview?.status ?? 'draft'}). Run works in your browser; Submit, hints and the solution are off, and nothing is saved.</p>
            {ch.preview?.note && <p className="mt-1 text-amber-200">{ch.preview.note}</p>}
          </div>
        )}
        {claimed && <p role="status" className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{claimed}</p>}

        <div role="tablist" aria-label="Challenge" className="mt-4 flex gap-1 rounded-xl border border-white/10 bg-stone-950 p-1 lg:hidden">
          {tabBtn('problem', 'Problem')}{tabBtn('code', isCmd ? 'Terminal' : 'Code')}{tabBtn('results', 'Results')}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section aria-label="Problem" className={`${tab === 'problem' ? '' : 'hidden'} min-w-0 space-y-5 rounded-2xl border border-white/10 bg-stone-950 p-4 sm:p-5 lg:block`}>
            <Statement text={ch.statementMd} />
            {ch.constraintsMd && <div><h2 className="text-sm font-bold text-white">Constraints</h2><Statement text={ch.constraintsMd} className="mt-1" /></div>}
            <div>
              <h2 className="text-sm font-bold text-white">Sample tests</h2>
              <ul className="mt-2 space-y-2">
                {samples.map((s) => (
                  <li key={s.id} className="rounded-lg border border-white/10 p-3 text-xs">
                    <p className="font-semibold text-stone-200">{s.name}</p>
                    {s.kind === 'stdout'
                      ? <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <div><p className="text-stone-500">Input</p><pre className="mt-1 whitespace-pre-wrap rounded bg-black/50 p-2 font-mono text-stone-200">{s.stdin || '(none)'}</pre></div>
                          <div><p className="text-stone-500">Expected output</p><pre className="mt-1 whitespace-pre-wrap rounded bg-black/50 p-2 font-mono text-stone-200">{s.expected}</pre></div>
                        </div>
                      : s.kind === 'call'
                        ? <p className="mt-2 font-mono text-stone-200">{s.call} → {s.expected}</p>
                        : <p className="mt-1 text-stone-300">{describeCheck(s as Check)}</p>}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-stone-500">{ch.tests.length - samples.length > 0 ? `Submit also runs ${ch.tests.length - samples.length} hidden test${ch.tests.length - samples.length === 1 ? '' : 's'}.` : 'Submit runs these tests on the server.'}</p>
            </div>
            {ch.hintCount > 0 && (
              <div>
                <h2 className="text-sm font-bold text-white">Hints</h2>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-300">{hints.map((h, i) => <li key={i} className="whitespace-pre-wrap">{h}</li>)}</ol>
                {preview && <p className="mt-1 text-xs text-stone-500">{ch.hintCount} hint{ch.hintCount === 1 ? '' : 's'}: learners open them one at a time (off in the preview).</p>}
                {!preview && hints.length < ch.hintCount && <button type="button" onClick={showHint} className="mt-2 text-sm font-semibold text-amber-400 hover:underline">Show hint {hints.length + 1} of {ch.hintCount}</button>}
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold text-white">Solution</h2>
              {preview
                ? <p className="mt-1 text-xs text-stone-500">Learners see it after their first submission (off in the preview).</p>
                : solution
                ? <div className="mt-2 space-y-2"><pre className="overflow-x-auto rounded-lg bg-black/60 p-3 font-mono text-xs text-stone-200">{solution.code ?? (solution.commands ?? []).join('\n')}</pre>{solution.explanationMd && <Statement text={solution.explanationMd} />}</div>
                : isSignedIn && (ch.history.length > 0 || submit?.saved)
                  ? <button type="button" onClick={showSolution} className="mt-2 text-sm font-semibold text-amber-400 hover:underline">Show the solution</button>
                  : <p className="mt-1 text-xs text-stone-500">{isSignedIn ? 'Opens after your first submission.' : 'Sign in and submit once to see the solution.'}</p>}
            </div>
            {isSignedIn && ch.history.length > 0 && (
              <div>
                <h2 className="text-sm font-bold text-white">Your submissions</h2>
                <ul className="mt-2 space-y-1 text-xs text-stone-400" data-testid="lab-history">
                  {ch.history.slice(0, 5).map((h, i) => <li key={i}>{new Date(h.at).toLocaleString()} · {h.passed} of {h.total} tests · {h.score} points</li>)}
                </ul>
              </div>
            )}
          </section>

          <div className="min-w-0 space-y-4">
            <section aria-label="Code" className={`${tab === 'code' ? '' : 'hidden'} overflow-hidden rounded-2xl border border-white/10 bg-stone-950 lg:block`}>
              {isCmd && sim ? (
                <div>
                  <div className="h-[40vh] min-h-[260px] lg:h-[300px]"><Terminal lines={term} onCommand={onCommand} disabled={!!busy} prompt={promptFor(sim)} placeholder={PLACEHOLDER[sim.kind]} /></div>
                  {sim.kind === 'linux' ? (
                    <div className="max-h-72 overflow-auto border-t border-white/10 p-3"><h2 className="mb-2 text-xs font-bold text-stone-400">Files</h2><FileTree sim={sim.sim} /></div>
                  ) : (
                  <div className="border-t border-white/10">
                    <div role="tablist" aria-label="Repository view" className="flex gap-1 p-2 text-xs">
                      {(['graph', 'files'] as const).map((v) => (
                        <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                          className={`rounded px-3 py-1 font-bold ${view === v ? 'bg-white/15 text-white' : 'text-stone-400'}`}>{v === 'graph' ? 'Commit graph' : 'Files'}</button>
                      ))}
                    </div>
                    <div className="max-h-64 overflow-auto px-2 pb-3">
                      {view === 'graph'
                        ? <RepoGraph repo={repoState(sim.sim)} />
                        : <ul aria-label="Files" className="space-y-1 font-mono text-xs text-stone-300">{Object.keys(sim.sim.work).sort().map((f) => <li key={f}>{f}</li>)}{Object.keys(sim.sim.work).length === 0 && <li className="text-stone-500">No files</li>}</ul>}
                    </div>
                  </div>
                  )}
                </div>
              ) : (
                <div className="h-[50vh] min-h-[300px] lg:h-[420px]">
                  <Editor height="100%" defaultLanguage="python" theme="vs-dark" value={code} onChange={onCode}
                    options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4 }} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-3">
                <button type="button" onClick={doRun} disabled={!!busy} className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">{busy === 'run' ? 'Running…' : 'Run'}</button>
                <button type="button" onClick={doSubmit} disabled={preview || !!busy || (isCmd ? cmds.length === 0 : !code.trim())} title={preview ? 'Submit is off in the preview' : undefined} className="rounded-full bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-50">{busy === 'submit' ? 'Submitting…' : 'Submit'}</button>
                <button type="button" onClick={reset} disabled={!!busy} className="rounded-full px-3 py-2 text-sm text-stone-400 hover:text-white">Reset</button>
                <span className="ml-auto hidden text-xs text-stone-500 sm:inline">Ctrl+Enter runs · Ctrl+Shift+Enter submits</span>
              </div>
            </section>

            <section aria-label="Results" className={`${tab === 'results' ? '' : 'hidden'} space-y-4 rounded-2xl border border-white/10 bg-stone-950 p-4 lg:block`}>
              {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
              {!run && !submit && !message && <p className="text-sm text-stone-500">{isCmd ? 'Run the commands in the terminal, then press Run to check the sample tests. Submit checks every test.' : 'Run your code to check it against the sample tests. Submit checks every test.'}</p>}
              {submit && (
                <div className="space-y-3" data-testid="lab-submit-result">
                  <p className={`text-lg font-bold ${submit.allPassed ? 'text-emerald-400' : 'text-amber-400'}`}>{submit.allPassed ? 'All tests pass!' : 'Not yet'} · {submit.score} of {ch.points} points</p>
                  {!isSignedIn && <p className="text-xs text-stone-400">You are not signed in, so this result is not saved.</p>}
                  <ResultsList rows={submit.results} title="Submit" />
                  <button type="button" onClick={onNext} className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black hover:bg-stone-200">{next ? 'Next question' : 'Back to Labs'}</button>
                </div>
              )}
              {run && <ResultsList rows={run} title="Run (sample tests)" />}
            </section>
          </div>
        </div>
      </main>
      <SignInDialog open={dialog} onClose={() => { pendingNext.current = false; setDialog(false); }} result={submit ? { passed: submit.passed, total: submit.total } : null} returnTo={next ? `/labs/${trackSlug}/${next}` : '/labs'} />
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-black"><Navbar /><main className="mx-auto w-full max-w-5xl flex-grow px-4 pt-28">{children}</main></div>;
}
