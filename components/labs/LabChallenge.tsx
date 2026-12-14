'use client';
// /labs/{track}/{slug}: one challenge as a full-screen workspace (docs/architecture/labs-challenge-layout.md; open-labs.md sections 3, 15, 16, 27 and 28).
// A slim lab bar (track, ‹ › to the neighbouring questions, sign-in). Left: Question (statement, samples, hints one at a time), Solution (after a
// saved submission: 2 free per track, then bought with points, docs/architecture/labs-open-and-solution-points.md) and Submissions tabs. A divider resizes the panels (dragged or with the arrow keys, kept in localStorage). Right: the workspace
// of the lab's kind (Python: editor; Git: terminal, commit graph and files; Linux: terminal and file tree) and a Console that opens on Run
// (browser, samples) or Submit (server, every test). Phone: Problem, Code and Console tabs, Run and Submit at the bottom.
// Every challenge is open to guests; after a Submit, Next offers sign-in to keep the answer ("Not now" moves on).
// `preview` (the admin's learner preview at /preview/labs/{track}/{slug}, docs/architecture/labs-import-and-preview.md section 4): the DRAFT,
// read with ?draft=1; Run works in the browser; Submit, hints and the solution are off and nothing is sent or saved; the code is kept apart.
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { UserButton, useUser } from '@clerk/nextjs';
import { ChevronLeft, ChevronRight, ChevronUp, CodeXml, FileText, History, Lightbulb, List as ListIcon, RotateCcw, Terminal as TerminalIcon, type LucideIcon } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Statement from '@/components/labs/Statement';
import ResultsList, { type ResultRow } from '@/components/labs/ResultsList';
import SignInDialog from '@/components/labs/SignInDialog';
import { useGuestClaim } from '@/components/labs/useGuestClaim';
import Terminal, { type TermLine } from '@/components/labs/Terminal';
import RepoGraph from '@/components/labs/RepoGraph';
import FileTree from '@/components/labs/FileTree';
import { keepGuest, type CatalogTrack } from '@/lib/labs/learner';
import { SPLIT, SPLIT_KEY, neighbours, readSplit, splitAfterKey, splitFromPointer, codeToShow } from '@/lib/labs/workspace';
import type { LearnerChallenge } from '@/lib/labs/learnerView';
import { accessMessage, type SolutionAccess } from '@/lib/labs/solutionPoints';
import { repoState } from '@/lib/labs/gitSim';
import { gradeCommandLab } from '@/lib/labs/gradeCommands';
import { starterFiles } from '@/lib/labs/files';
import { PLACEHOLDER, isCommandKind, promptFor, replayCommands, runCommand, startCommandLab, type CommandState } from '@/lib/labs/commandLab';
import { describeCheck } from '@/lib/labs/describe';
import type { Check, PythonCheck, PythonStarter } from '@/lib/labs/types';

const Editor = dynamic(() => import('@monaco-editor/react'), { ssr: false, loading: () => <div className="p-4 text-sm text-stone-500">Loading the editor…</div> });

type Preview = { status: string; live: boolean; note: string | null };
type Challenge = LearnerChallenge & { preview?: Preview; solutionAccess?: SolutionAccess; history: { passed: number; total: number; score: number; hintsUsed: number; at: string }[] };
type SubmitData = { results: ResultRow[]; passed: number; total: number; score: number; allPassed: boolean; saved: boolean; solutionAccess?: SolutionAccess };
type Tab = 'problem' | 'code' | 'results';
type SideTab = 'question' | 'solution' | 'submissions';
const PILL: Record<string, string> = { easy: 'border-emerald-500/40 text-emerald-400', medium: 'border-amber-500/40 text-amber-400', hard: 'border-red-500/40 text-red-400' };
const KIND_LABEL: Record<string, string> = { python: 'Python', git: 'Git terminal', linux: 'Linux terminal' };
const saveSplit = (v: number) => { try { window.localStorage.setItem(SPLIT_KEY, String(v)); } catch { /* storage blocked */ } };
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
  const [missing, setMissing] = useState(false);
  const [track, setTrack] = useState<CatalogTrack | null>(null);
  const [code, setCode] = useState('');
  // The editor keeps its own text (uncontrolled): passing `value` back on every keystroke let a lagging render undo fast typing and move the
  // cursor. The page pushes text into it only when it loads the code or on Reset (putCode).
  const editorRef = useRef<{ getValue(): string; setValue(v: string): void } | null>(null);
  const codeRef = useRef('');
  const codeShown = useRef(false);
  const [openFile, setOpenFile] = useState<string | null>(null);        // a starting file shown in place of the editor; null is main.py
  codeRef.current = code;
  const [busy, setBusy] = useState<'run' | 'test' | 'submit' | null>(null);
  const [run, setRun] = useState<ResultRow[] | null>(null);
  // Python "Run": what the program printed, how it ended, and a note when it was stopped (docs/architecture/labs-run-with-input.md).
  const [program, setProgram] = useState<{ output: string; error: string | null; note: string | null } | null>(null);
  const [submit, setSubmit] = useState<SubmitData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [solution, setSolution] = useState<{ code?: string; commands?: string[]; explanationMd?: string } | null>(null);
  const [access, setAccess] = useState<SolutionAccess | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [solutionNote, setSolutionNote] = useState<string | null>(null);
  const [cmds, setCmds] = useState<string[]>([]);
  const [term, setTerm] = useState<TermLine[]>([]);
  const [sim, setSim] = useState<CommandState | null>(null);
  const [view, setView] = useState<'graph' | 'files'>('graph');
  const [tab, setTab] = useState<Tab>('problem');
  const [side, setSide] = useState<SideTab>('question');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [split, setSplit] = useState<number>(SPLIT.start);
  const workspace = useRef<HTMLDivElement>(null);
  const hintsBox = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [dialog, setDialog] = useState(false);
  const pendingNext = useRef(false);
  const termLoaded = useRef(false);
  const started = useRef(Date.now());

  const load = useCallback(() => {
    fetch(`/api/labs/challenges/${encodeURIComponent(slug)}${preview ? '?draft=1' : ''}`).then(async (r) => {
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.success) { setMissing(true); return; }
      setCh(j.data);
      setAccess(j.data.solutionAccess ?? null);
      if (isCommandKind(j.data.kind)) {
        if (!termLoaded.current) {   // once per page: a reload after sign-in keeps the learner's terminal
          termLoaded.current = true;
          const saved = savedCmds(slug, preview);
          const r = replayCommands(j.data.kind, j.data.starter, saved);
          setSim(r.state); setCmds(saved); setTerm(r.lines);
        }
      } else {
        const first = codeToShow(codeShown.current, codeRef.current, window.localStorage.getItem(codeKey(slug, preview)), (j.data.starter as PythonStarter).code);
        codeShown.current = true;
        codeRef.current = first;   // two answers can arrive before the next render: the second must read the first one's code
        setCode(first);
        if (editorRef.current && editorRef.current.getValue() !== first) editorRef.current.setValue(first);
      }
    }).catch(() => setMissing(true));
  }, [slug, preview]);
  useEffect(load, [load, isSignedIn]);
  useEffect(() => {
    if (preview) return;                                 // no Next question in the preview
    fetch('/api/labs/tracks').then((r) => r.json()).then((j) => setTrack((j?.data as CatalogTrack[] | undefined)?.find((t) => t.slug === trackSlug) ?? null)).catch(() => {});
  }, [trackSlug, isSignedIn, preview]);

  useEffect(() => { try { setSplit(readSplit(window.localStorage.getItem(SPLIT_KEY))); } catch { /* storage blocked */ } }, []);
  const { prev, next } = neighbours(track, slug);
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

  // Test samples (Python) and Run (git and linux): the sample tests, graded in the browser.
  const doCheck = useCallback(async () => {
    if (!ch || busy) return;
    setBusy('test'); setMessage(null); setProgram(null); setTab('results'); setConsoleOpen(true);
    if (isCommandKind(ch.kind)) {
      const graded = gradeCommandLab(ch.kind, ch.starter, ch.samples, cmds);
      setRun(ch.samples.map((c, i) => ({ id: c.id, name: c.name, visibility: 'sample', pass: graded[i].pass, actual: graded[i].actual })));
      setBusy(null);
      return;
    }
    try {
      const { runSamples } = await import('@/lib/labs/browserRun');
      const r = await runSamples(code, ch.samples as PythonCheck[], starterFiles(ch.starter));
      if (r.status === 'timeout') setMessage('Your program ran for too long (20 seconds). Check for an endless loop.');
      else if (r.status === 'error') setMessage(r.message);
      else setRun((ch.samples as PythonCheck[]).map((c, i) => ({ id: c.id, name: c.name, visibility: 'sample', pass: r.results[i].pass, ...(c.kind === 'code' ? { note: r.results[i].actual || undefined } : { expected: c.expected, actual: r.results[i].actual }) })));
    } finally { setBusy(null); }
  }, [ch, busy, code, cmds]);

  // Run (Python): the program on its own; a pop-up asks for each input() with its prompt text, as in the course lab.
  const doProgram = useCallback(async () => {
    if (!ch || busy || isCommandKind(ch.kind)) return;
    setBusy('run'); setMessage(null); setRun(null); setProgram({ output: '', error: null, note: null }); setTab('results'); setConsoleOpen(true);
    try {
      const [{ runProgram }, { interactiveRun }] = await Promise.all([import('@/lib/labs/browserRun'), import('@/lib/labs/interactiveRun')]);
      const r = await interactiveRun((answers) => runProgram(code, answers, starterFiles(ch.starter)), (prompt) => window.prompt(prompt || 'Input:'), (output) => setProgram({ output, error: null, note: null }));
      setProgram(r);
    } finally { setBusy(null); }
  }, [ch, busy, code]);
  const doRun = isCommandKind(ch?.kind ?? 'python') ? doCheck : doProgram;

  const doSubmit = useCallback(async () => {
    if (!ch || busy || preview) return;                 // the preview never sends anything
    setBusy('submit'); setMessage(null); setTab('results'); setConsoleOpen(true);
    try {
      const res = await fetch(`/api/labs/challenges/${encodeURIComponent(slug)}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(isCommandKind(ch.kind) ? { commands: cmds } : { code }), hintsUsed: hints.length, durationMs: Date.now() - started.current }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.success) { setMessage(j?.error ?? 'The submission could not be graded. Try again.'); return; }
      const d = j.data as SubmitData;
      setSubmit(d);
      if (d.solutionAccess) setAccess(d.solutionAccess);
      if (!isSignedIn) keepGuest(window.sessionStorage, { slug, trackSlug, ...(isCommandKind(ch.kind) ? { commands: cmds } : { code }), result: { passed: d.passed, total: d.total, score: d.score }, at: Date.now() });
      else if (d.saved) load();
      else setMessage('Graded, but your attempt could not be saved this time.');
    } catch { setMessage('The submission could not be sent. Check your connection.'); }
    finally { setBusy(null); }
  }, [ch, busy, preview, slug, code, cmds, hints.length, isSignedIn, trackSlug, load]);

  // A guest who submitted is offered sign-in to keep the answer; "Not now" (or Escape) still moves on.
  const onNext = () => { if (!isSignedIn && submit) { pendingNext.current = true; setDialog(true); return; } goNext(); };
  const reset = () => {
    if (!ch) return;
    if (isCommandKind(ch.kind)) {
      setSim(startCommandLab(ch.kind, ch.starter)); setCmds([]); setTerm([]);
      try { window.localStorage.removeItem(cmdsKey(slug, preview)); } catch { /* storage blocked */ }
    } else { const t = (ch.starter as PythonStarter).code; onCode(t); editorRef.current?.setValue(t); }
    setRun(null); setSubmit(null); setMessage(null);
  };
  const showHint = async () => {
    if (!ch || hints.length >= ch.hintCount) return;
    const j = await fetch(`/api/labs/hint/${encodeURIComponent(slug)}/${hints.length + 1}`).then((r) => r.json()).catch(() => null);
    if (j?.success) setHints((h) => [...h, j.data.text]);
  };
  // The editor's Hint button: open the next hint and show it in the Question tab.
  const onHintButton = async () => {
    setSide('question'); setTab('problem');
    await showHint();
    requestAnimationFrame(() => hintsBox.current?.scrollIntoView({ block: 'nearest' }));
  };
  const showSolution = async () => {
    setSolutionNote(null);
    const j = await fetch(`/api/labs/solution/${encodeURIComponent(slug)}`).then((r) => r.json()).catch(() => null);
    if (j?.success) setSolution(j.data);
    else { if (j?.access) setAccess(j.access); setSolutionNote(j?.error ?? 'The solution could not be loaded.'); }
  };
  // Opens the solution: one of the track's free ones, or the price in points (the server decides and spends; never twice).
  const unlockSolution = async () => {
    if (unlocking) return;
    setUnlocking(true); setSolutionNote(null);
    try {
      const r = await fetch(`/api/labs/solution/${encodeURIComponent(slug)}/unlock`, { method: 'POST' });
      const j = await r.json().catch(() => null);
      if (j?.success) {
        setSolution(j.data.solution); setAccess({ state: 'unlocked' });
        if (j.data.cost > 0 && !j.data.already) setSolutionNote(`${j.data.cost} points spent.`);
      } else { if (j?.access) setAccess(j.access); setSolutionNote(j?.error ?? 'The solution could not be opened.'); }
    } catch { setSolutionNote('The solution could not be opened. Check your connection.'); }
    finally { setUnlocking(false); }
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
  if (!ch) return <Shell><p className="text-stone-500">Loading the challenge…</p></Shell>;

  const samples = ch.samples;
  const ruleFailed = !!submit && submit.results.some((r) => !r.pass && samples.some((s) => s.id === r.id && s.kind === 'code'));
  const isCmd = isCommandKind(ch.kind);
  const extraFiles = !isCmd ? starterFiles(ch.starter) : undefined;     // the lab's starting files, shown read only beside main.py
  const hidden = ch.tests.length - samples.length;
  const phoneTab = (t: Tab, label: string) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
      className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-bold ${tab === t ? 'bg-amber-500 text-black' : 'text-stone-300'}`}>{label}</button>
  );
  const sideTab = (t: SideTab, label: string, Icon: LucideIcon) => (
    <button type="button" role="tab" aria-selected={side === t} onClick={() => setSide(t)}
      className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold ${side === t ? 'border-amber-500 text-white' : 'border-transparent text-stone-400 hover:text-white'}`}>
      <Icon aria-hidden className="h-4 w-4" />{label}
    </button>
  );
  const runButtons = (
    <>
      <button type="button" onClick={doRun} disabled={!!busy} className="rounded-lg border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">{busy === 'run' || (isCmd && busy === 'test') ? 'Running…' : 'Run'}</button>
      {!isCmd && <button type="button" onClick={doCheck} disabled={!!busy} className="rounded-lg border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50">{busy === 'test' ? 'Testing…' : 'Test samples'}</button>}
      <button type="button" onClick={doSubmit} disabled={preview || !!busy || (isCmd ? cmds.length === 0 : !code.trim())} title={preview ? 'Submit is off in the preview' : undefined} className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{busy === 'submit' ? 'Submitting…' : 'Submit'}</button>
    </>
  );
  const onDividerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
  };
  const onDividerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = workspace.current?.getBoundingClientRect();
    if (dragging.current && box) setSplit(splitFromPointer(e.clientX, box.left, box.width));
  };
  const onDividerUp = () => { if (dragging.current) { dragging.current = false; saveSplit(split); } };
  const onDividerKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const v = splitAfterKey(split, e.key);
    if (v === null) return;
    e.preventDefault(); setSplit(v); saveSplit(v);
  };
  const base = preview ? '/preview/labs' : '/labs';

  return (
    <div className="flex h-[100dvh] flex-col bg-black">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-3">
        <Link href="/" aria-label="Home" className="flex items-center gap-2">
          <img src="/logo.png" alt="" className="h-6 w-auto" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <span className="hidden font-display text-sm font-black text-white sm:inline">SHIVAM.</span>
        </Link>
        <span aria-hidden className="mx-1 h-5 w-px bg-white/10" />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1">
          <Link href={preview ? base : `/labs#${trackSlug}`} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-stone-200 hover:bg-white/5">
            <ListIcon aria-hidden className="h-4 w-4 shrink-0" />
            <span className="truncate">{preview ? 'Labs preview' : track?.title ?? 'Labs'}</span>
          </Link>
          {!preview && (
            <>
              <NavArrow href={prev ? `/labs/${trackSlug}/${prev}` : null} label="Previous question"><ChevronLeft className="h-4 w-4" /></NavArrow>
              <NavArrow href={next ? `/labs/${trackSlug}/${next}` : null} label="Next question in the track"><ChevronRight className="h-4 w-4" /></NavArrow>
            </>
          )}
        </nav>
        <div className="ml-auto flex items-center">
          {isSignedIn ? <UserButton /> : <button type="button" onClick={() => setDialog(true)} className="rounded-lg border border-white/15 px-3 py-1 text-sm font-semibold text-white hover:bg-white/10">Sign in</button>}
        </div>
      </header>

      {(preview || claimed) && (
        <div className="shrink-0 px-2 pt-2">
          {preview && (
            <div role="note" data-testid="lab-preview-banner" className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-100">
              <p><span className="font-bold">Learner preview of the draft</span> ({ch.preview?.status ?? 'draft'}). Run works in your browser; Submit, hints and the solution are off, and nothing is saved.</p>
              {ch.preview?.note && <p className="mt-1 text-amber-200">{ch.preview.note}</p>}
            </div>
          )}
          {claimed && <p role="status" className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300 first:mt-0">{claimed}</p>}
        </div>
      )}

      <div role="tablist" aria-label="Challenge" className="mx-2 mt-2 flex shrink-0 gap-1 rounded-xl border border-white/10 bg-stone-950 p-1 lg:hidden">
        {phoneTab('problem', 'Problem')}{phoneTab('code', isCmd ? 'Terminal' : 'Code')}{phoneTab('results', 'Console')}
      </div>

      <div ref={workspace} className="flex min-h-0 flex-1 p-2" style={{ '--split': `${split}%` } as React.CSSProperties}>
        <section aria-label="Problem" className={`${tab === 'problem' ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-stone-950 lg:flex lg:w-[var(--split)] lg:flex-none`}>
          <div role="tablist" aria-label="Question panel" className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-2">
            {sideTab('question', 'Question', FileText)}{sideTab('solution', 'Solution', Lightbulb)}{sideTab('submissions', 'Submissions', History)}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {side === 'question' && (
              <div className="space-y-5">
                <div>
                  <h1 className="text-xl font-bold text-white sm:text-2xl">{ch.title}</h1>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className={`rounded-full border px-2.5 py-0.5 font-semibold capitalize ${PILL[ch.difficulty] ?? ''}`}>{ch.difficulty}</span>
                    <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-stone-300">{ch.points} points</span>
                  </div>
                </div>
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
                              {s.compare === 'pattern' && <p className="text-stone-400 sm:col-span-2">Parts in {'{ }'} are your choice: any value is accepted there. The same name must have the same value everywhere.</p>}
                            </div>
                          : s.kind === 'call'
                            ? <p className="mt-2 font-mono text-stone-200">{s.call} → {s.expected}</p>
                            : <p className="mt-1 text-stone-300">{describeCheck(s as Check)}</p>}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-stone-500">{hidden > 0 ? `Submit also runs ${hidden} hidden test${hidden === 1 ? '' : 's'}.` : 'Submit runs these tests on the server.'}</p>
                </div>
                {ch.hintCount > 0 && (
                  <div ref={hintsBox}>
                    <h2 className="text-sm font-bold text-white">Hints</h2>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-300">{hints.map((h, i) => <li key={i} className="whitespace-pre-wrap">{h}</li>)}</ol>
                    {preview && <p className="mt-1 text-xs text-stone-500">{ch.hintCount} hint{ch.hintCount === 1 ? '' : 's'}: learners open them one at a time (off in the preview).</p>}
                    {!preview && hints.length < ch.hintCount && <button type="button" onClick={showHint} className="mt-2 text-sm font-semibold text-amber-400 hover:underline">Show hint {hints.length + 1} of {ch.hintCount}</button>}
                  </div>
                )}
              </div>
            )}
            {side === 'solution' && (
              <div>
                <h2 className="text-sm font-bold text-white">Solution</h2>
                {preview
                  ? <p className="mt-1 text-xs text-stone-500">Learners see it after their first submission (off in the preview).</p>
                  : solution
                  ? <div className="mt-2 space-y-2">{solutionNote && <p role="status" className="text-sm text-stone-400">{solutionNote}</p>}<pre className="overflow-x-auto rounded-lg bg-black/60 p-3 font-mono text-xs text-stone-200">{solution.code ?? (solution.commands ?? []).join('\n')}</pre>{solution.explanationMd && <Statement text={solution.explanationMd} />}</div>
                  : <SolutionGate access={access ?? { state: isSignedIn ? 'submit-first' : 'signed-out' }} busy={unlocking} note={solutionNote}
                      onShow={showSolution} onUnlock={unlockSolution} onSignIn={() => setDialog(true)} />}
              </div>
            )}
            {side === 'submissions' && (
              <div>
                <h2 className="text-sm font-bold text-white">Your submissions</h2>
                {isSignedIn && ch.history.length > 0
                  ? <ul className="mt-2 divide-y divide-white/5 text-sm" data-testid="lab-history">
                      {ch.history.slice(0, 20).map((h, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-x-3 py-2">
                          <span className={`font-semibold ${h.passed === h.total ? 'text-emerald-400' : 'text-amber-400'}`}>{h.passed === h.total ? 'All tests pass' : 'Not yet'}</span>
                          <span className="text-stone-300">{h.passed} of {h.total} tests · {h.score} points</span>
                          <span className="ml-auto text-xs text-stone-500">{new Date(h.at).toLocaleString()}</span>
                        </li>
                      ))}
                    </ul>
                  : <p className="mt-1 text-sm text-stone-400">{preview ? 'Nothing is saved in the preview.' : isSignedIn ? 'No submissions yet. Submit your answer to see it here.' : 'Sign in to keep your submissions.'}</p>}
              </div>
            )}
          </div>
        </section>

        <div role="separator" aria-orientation="vertical" aria-label="Resize the question panel" aria-valuenow={split} aria-valuemin={SPLIT.min} aria-valuemax={SPLIT.max} tabIndex={0}
          onPointerDown={onDividerDown} onPointerMove={onDividerMove} onPointerUp={onDividerUp} onPointerCancel={onDividerUp} onKeyDown={onDividerKey}
          data-testid="lab-divider" className="group hidden w-2 shrink-0 cursor-col-resize touch-none items-center justify-center focus:outline-none lg:flex">
          <span className="h-10 w-1 rounded-full bg-white/15 group-hover:bg-amber-500/70 group-focus-visible:bg-amber-500" />
        </div>

        <div className={`${tab === 'problem' ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-stone-950 lg:flex`}>
          <section aria-label="Code" className={`${tab === 'code' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col lg:flex`}>
            <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/10 px-3 text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-stone-200">{isCmd ? <TerminalIcon aria-hidden className="h-4 w-4" /> : <CodeXml aria-hidden className="h-4 w-4" />}{KIND_LABEL[ch.kind] ?? ch.kind}</span>
              <div className="ml-auto flex items-center gap-1">
                {ch.hintCount > 0 && !preview && (
                  <button type="button" onClick={onHintButton} disabled={hints.length >= ch.hintCount} className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-xs font-semibold text-amber-300 hover:bg-white/5 disabled:opacity-40">
                    <Lightbulb aria-hidden className="h-3.5 w-3.5" />Hint
                  </button>
                )}
                <button type="button" onClick={reset} disabled={!!busy} aria-label="Reset" title="Reset to the starting point" className="rounded-md p-1.5 text-stone-400 hover:bg-white/5 hover:text-white disabled:opacity-40"><RotateCcw aria-hidden className="h-4 w-4" /></button>
              </div>
            </div>
            {isCmd && sim ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-[200px] flex-1"><Terminal lines={term} onCommand={onCommand} disabled={!!busy} prompt={promptFor(sim)} placeholder={PLACEHOLDER[sim.kind]} /></div>
                {sim.kind === 'linux' ? (
                  <div className="max-h-[35%] shrink-0 overflow-auto border-t border-white/10 p-3"><h2 className="mb-2 text-xs font-bold text-stone-400">Files</h2><FileTree sim={sim.sim} /></div>
                ) : (
                  <div className="flex max-h-[40%] shrink-0 flex-col border-t border-white/10">
                    <div role="tablist" aria-label="Repository view" className="flex gap-1 p-2 text-xs">
                      {(['graph', 'files'] as const).map((v) => (
                        <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                          className={`rounded px-3 py-1 font-bold ${view === v ? 'bg-white/15 text-white' : 'text-stone-400'}`}>{v === 'graph' ? 'Commit graph' : 'Files'}</button>
                      ))}
                    </div>
                    <div className="min-h-0 overflow-auto px-2 pb-3">
                      {view === 'graph'
                        ? <RepoGraph repo={repoState(sim.sim)} />
                        : <ul aria-label="Files" className="space-y-1 font-mono text-xs text-stone-300">{Object.keys(sim.sim.work).sort().map((f) => <li key={f}>{f}</li>)}{Object.keys(sim.sim.work).length === 0 && <li className="text-stone-500">No files</li>}</ul>}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-[240px] flex-1 flex-col">
                {extraFiles && (
                  <div role="tablist" aria-label="Files" className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 text-xs">
                    {['main.py', ...Object.keys(extraFiles)].map((n) => {
                      const on = (n === 'main.py' && !openFile) || n === openFile;
                      return <button key={n} type="button" role="tab" aria-selected={on} onClick={() => setOpenFile(n === 'main.py' ? null : n)}
                        className={`shrink-0 rounded px-3 py-1 font-mono font-bold ${on ? 'bg-white/15 text-white' : 'text-stone-400 hover:text-white'}`}>{n}</button>;
                    })}
                  </div>
                )}
                {extraFiles && openFile && (
                  <div className="min-h-0 flex-1 overflow-auto p-3">
                    <p className="mb-2 text-xs text-stone-400">Read only. Your program finds {openFile} in its working folder, so open("{openFile}") works.</p>
                    <pre aria-label={`File ${openFile}`} className="whitespace-pre-wrap break-words rounded-lg bg-black/60 p-3 font-mono text-sm text-stone-200">{extraFiles[openFile]}</pre>
                  </div>
                )}
                <div className={`min-h-[200px] flex-1 ${extraFiles && openFile ? 'hidden' : ''}`}>
                <Editor height="100%" defaultLanguage="python" theme="vs-dark" defaultValue={code} onChange={onCode}
                  onMount={(ed) => { editorRef.current = ed; if (ed.getValue() !== codeRef.current) ed.setValue(codeRef.current); }}
                  options={{ minimap: { enabled: false }, fontSize: 14, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4 }} />
                </div>
              </div>
            )}
          </section>

          <section id="lab-console" aria-label="Console" className={`${tab === 'results' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 ${consoleOpen ? 'lg:flex lg:h-[40%] lg:flex-none lg:border-t lg:border-white/10' : 'lg:hidden'}`}>
            {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
            {!run && !submit && !message && !program && <p className="text-sm text-stone-500">{isCmd ? 'Run the commands in the terminal, then press Run to check the sample tests. Submit checks every test.' : 'Run your code to see what it prints. Test samples checks the sample tests and Submit checks every test.'}</p>}
            {program && (
              <section aria-label="Output" data-testid="lab-output" className="space-y-2">
                <h3 className="text-sm font-bold text-white">Output</h3>
                <pre className="whitespace-pre-wrap break-words rounded-lg bg-black/60 p-3 font-mono text-sm text-stone-200">{program.output || (busy ? '' : '(no output)')}</pre>
                {program.error && <pre role="alert" className="whitespace-pre-wrap break-words rounded-lg bg-red-950/40 p-3 font-mono text-xs text-red-300">{program.error}</pre>}
                {program.note && <p role="status" className="text-sm text-amber-300">{program.note}</p>}
              </section>
            )}
            {submit && (
              <div className="space-y-3" data-testid="lab-submit-result">
                <p className={`text-lg font-bold ${submit.allPassed ? 'text-emerald-400' : 'text-amber-400'}`}>{submit.allPassed ? 'All tests pass!' : 'Not yet'} · {submit.score} of {ch.points} points</p>
                {ruleFailed && <p className="text-xs text-amber-300">No points until every code rule passes.</p>}
                {!isSignedIn && <p className="text-xs text-stone-400">You are not signed in, so this result is not saved.</p>}
                <ResultsList rows={submit.results} title="Submit" />
                <button type="button" onClick={onNext} className="rounded-lg bg-white px-5 py-2 text-sm font-bold text-black hover:bg-stone-200">{next ? 'Next question' : 'Back to Labs'}</button>
              </div>
            )}
            {run && <ResultsList rows={run} title={isCmd ? 'Run (sample tests)' : 'Test samples'} />}
          </section>

          <div className="hidden h-12 shrink-0 items-center gap-2 border-t border-white/10 px-3 lg:flex">
            <button type="button" onClick={() => setConsoleOpen((o) => !o)} aria-expanded={consoleOpen} aria-controls="lab-console" className="flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-stone-200 hover:bg-white/5">
              Console <ChevronUp aria-hidden className={`h-4 w-4 transition-transform ${consoleOpen ? 'rotate-180' : ''}`} />
            </button>
            <span className="text-xs text-stone-500">Ctrl+Enter runs · Ctrl+Shift+Enter submits</span>
            <div className="ml-auto flex items-center gap-2">{runButtons}</div>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/10 px-3 py-2 lg:hidden">{runButtons}</div>

      <SignInDialog open={dialog} onClose={() => { const go = pendingNext.current; pendingNext.current = false; setDialog(false); if (go) goNext(); }} result={submit ? { passed: submit.passed, total: submit.total } : null} returnTo={pendingNext.current ? (next ? `/labs/${trackSlug}/${next}` : '/labs') : returnTo} />
    </div>
  );
}

// The Solution tab below the heading: what this learner may do now (docs/architecture/labs-open-and-solution-points.md section 2).
function SolutionGate({ access, busy, note, onShow, onUnlock, onSignIn }: { access: SolutionAccess; busy: boolean; note: string | null; onShow: () => void; onUnlock: () => void; onSignIn: () => void }) {
  const btn = 'mt-3 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400 disabled:opacity-60';
  return (
    <div data-testid="solution-gate" data-state={access.state} className="mt-1">
      {access.state !== 'unlocked' && <p className="text-sm text-stone-300">{accessMessage(access)}</p>}
      {access.state === 'unlocked' && <button type="button" onClick={onShow} className={btn}>Show the solution</button>}
      {access.state === 'free' && <button type="button" onClick={onUnlock} disabled={busy} className={btn}>{busy ? 'Opening…' : 'Open the solution (free)'}</button>}
      {access.state === 'buy' && <button type="button" onClick={onUnlock} disabled={busy} className={btn}>{busy ? 'Opening…' : `Open the solution for ${access.price} points`}</button>}
      {access.state === 'signed-out' && <button type="button" onClick={onSignIn} className={btn}>Sign in</button>}
      {note && <p role="status" className="mt-2 text-sm text-stone-400">{note}</p>}
    </div>
  );
}

function NavArrow({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const cls = 'rounded-md p-1.5';
  return href
    ? <Link href={href} aria-label={label} title={label} className={`${cls} text-stone-300 hover:bg-white/5 hover:text-white`}>{children}</Link>
    : <span aria-label={`${label} (none)`} role="img" className={`${cls} text-stone-700`}>{children}</span>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-black"><Navbar /><main className="mx-auto w-full max-w-5xl flex-grow px-4 pt-28">{children}</main></div>;
}
