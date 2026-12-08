'use client';
// /labs: published labs under technology tabs, one table per track (docs/architecture/labs-catalog-tabs.md; open-labs.md sections 3 and 15).
// Guests may open the one "Free to try" challenge of each track; any other challenge opens the sign-in dialog.
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Boxes, CircleCheck, CircleDashed, CodeXml, Container, Database, GitBranch, Lock, Search, Terminal, type LucideIcon } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import SignInDialog from '@/components/labs/SignInDialog';
import { useGuestClaim } from '@/components/labs/useGuestClaim';
import type { CatalogChallenge, CatalogTrack } from '@/lib/labs/learner';
import { filterTracks, initialTab, labTabs, levelTables, rowStatus, tabStats, trackSolved, type LabTab, type LabTabId, type TabStats } from '@/lib/labs/catalogTabs';
import type { Difficulty } from '@/lib/labs/types';

const ICON: Record<LabTabId, LucideIcon> = { python: CodeXml, git: GitBranch, linux: Terminal, docker: Container, kubernetes: Boxes, sql: Database };
const DIFF_TEXT: Record<string, string> = { easy: 'text-emerald-400', medium: 'text-amber-400', hard: 'text-red-400' };
const DIFF_STROKE: Record<Difficulty, string> = { easy: '#34d399', medium: '#fbbf24', hard: '#f87171' };
const DIFF_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export default function LabsPage() {
  const [tracks, setTracks] = useState<CatalogTrack[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [tab, setTab] = useState<LabTabId | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    fetch('/api/labs/tracks').then((r) => r.json()).then((j) => {
      if (!j?.success) throw new Error(j?.error || 'failed');
      setTracks(j.data); setSignedIn(!!j.signedIn);
    }).catch(() => setError('The labs could not be loaded. Try again in a minute.'));
  }, []);
  useEffect(load, [load]);
  const claimed = useGuestClaim(load);

  const tabs = useMemo(() => labTabs(tracks ?? []), [tracks]);
  // The first tab, once the list has loaded: ?tab=, else the tab of the #track ("Practice this course"), else the first one with labs.
  useEffect(() => {
    if (!tracks || tab) return;
    const params = new URLSearchParams(window.location.search);
    setTab(initialTab(tabs, params.get('tab'), decodeURIComponent(window.location.hash.slice(1)) || null, tracks));
  }, [tracks, tabs, tab]);
  // "Practice this course" links to /labs#{track}: scroll to it once its tab is shown.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (tracks && tab && id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [tracks, tab]);
  // A #track link followed while already on /labs changes only the hash: open that track's tab and scroll to it.
  useEffect(() => {
    if (!tracks) return;
    const onHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const t = id ? tracks.find((x) => x.slug === id) : undefined;
      if (!t) return;
      setTab(initialTab(tabs, null, id, tracks));
      setQuery('');
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [tracks, tabs]);

  const pick = (id: LabTabId) => {
    setTab(id); setQuery('');
    window.history.replaceState(null, '', `/labs?tab=${id}`);
  };
  const current = tabs.find((t) => t.id === tab) ?? null;
  const shown = useMemo(() => (tracks && current ? filterTracks(tracks, current, query) : []), [tracks, current, query]);
  const stats = useMemo(() => (tracks && current ? tabStats(tracks, current, signedIn) : null), [tracks, current, signedIn]);
  const tabTracks = current ? filterTracks(tracks ?? [], current, '') : [];

  return (
    <div className="relative flex min-h-screen flex-col bg-black">
      <Navbar />
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-grow px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-black text-white md:text-6xl">Labs</h1>
        <p className="mt-4 max-w-2xl text-stone-400">Practise with small hands-on challenges. Run your work against the sample tests, then submit it against every test. One question of each lab is free to try without an account.</p>
        {claimed && <p role="status" className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{claimed}</p>}
        {error && <p role="alert" className="mt-8 text-red-400">{error}</p>}
        {!tracks && !error && <p className="mt-8 text-stone-500">Loading labs…</p>}

        {tracks && <TabBar tabs={tabs} current={tab} onPick={pick} />}
        {tracks && tracks.length === 0 && <p className="mt-8 text-stone-400">No labs are published yet. Come back soon.</p>}

        {tracks && current && stats && (
          <div id="labs-panel" role="tabpanel" aria-labelledby={`labs-tab-${current.id}`} className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 space-y-6">
              <HeaderCard tab={current} stats={stats} signedIn={signedIn} />
              {tabTracks.length > 1 && (
                <nav aria-label="Tracks" className="flex flex-wrap gap-2">
                  {tabTracks.map((t) => (
                    <button key={t.slug} type="button" onClick={() => document.getElementById(t.slug)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="rounded-full border border-white/10 bg-stone-900/80 px-4 py-1.5 text-sm font-semibold text-stone-300 hover:border-amber-500/40 hover:text-white">
                      {t.title} <span className="text-stone-500">{t.challenges.length}</span>
                    </button>
                  ))}
                </nav>
              )}
              <label className="relative block max-w-sm">
                <span className="sr-only">Search questions</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions"
                  className="w-full rounded-lg border border-white/10 bg-stone-900/80 py-2 pl-9 pr-3 text-sm text-white placeholder:text-stone-500 focus:border-amber-500/50 focus:outline-none" />
              </label>
              {shown.length === 0 && <p className="text-stone-400">No question matches “{query.trim()}”.</p>}
              {shown.map((t) => <TrackTable key={t.slug} track={t} signedIn={signedIn} onLocked={() => setLocked(true)} />)}
            </div>
            <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start" aria-label="Your progress">
              <ProgressCard stats={stats} signedIn={signedIn} label={current.label} />
              {!signedIn && (
                <div className="rounded-2xl border border-white/10 bg-stone-950/80 p-5 text-center">
                  <p className="text-sm text-stone-300">Sign in to save your progress and open every question.</p>
                  <button type="button" onClick={() => setLocked(true)} className="mt-3 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-black hover:bg-amber-400">Sign in</button>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
      <Footer />
      <SignInDialog open={locked} onClose={() => setLocked(false)} returnTo="/labs" />
    </div>
  );
}

function TabBar({ tabs, current, onPick }: { tabs: LabTab[]; current: LabTabId | null; onPick: (id: LabTabId) => void }) {
  const enabled = tabs.filter((t) => t.enabled);
  // Left and right arrows move between the tabs that have labs (WAI-ARIA tabs pattern).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = enabled.findIndex((t) => t.id === current);
    const next = enabled[(i + (e.key === 'ArrowRight' ? 1 : enabled.length - 1)) % enabled.length];
    if (next) { e.preventDefault(); onPick(next.id); document.getElementById(`labs-tab-${next.id}`)?.focus(); }
  };
  return (
    <div role="tablist" aria-label="Technologies" onKeyDown={onKey} className="-mx-4 mt-10 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const Icon = ICON[t.id];
        const on = t.id === current;
        return (
          <button key={t.id} id={`labs-tab-${t.id}`} type="button" role="tab" aria-selected={on} aria-controls={on ? 'labs-panel' : undefined}
            tabIndex={on ? 0 : -1} disabled={!t.enabled} aria-disabled={!t.enabled} title={t.enabled ? undefined : 'Coming soon'} onClick={() => onPick(t.id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
              on ? 'border-amber-500/60 bg-amber-500/10 text-white'
                : t.enabled ? 'border-white/10 bg-stone-950/80 text-stone-300 hover:border-white/25 hover:text-white'
                  : 'cursor-not-allowed border-white/5 bg-stone-950/40 text-stone-600'}`}>
            <Icon aria-hidden className="h-4 w-4" />
            {t.label}
            {t.enabled ? <span className={`rounded-full px-1.5 text-xs ${on ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-stone-400'}`}>{t.challengeCount}</span>
              : <span className="text-xs font-semibold text-stone-600">Coming soon</span>}
          </button>
        );
      })}
    </div>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-1 text-xl font-black text-white">{children}</p>
    </div>
  );
}

function HeaderCard({ tab, stats, signedIn }: { tab: LabTab; stats: TabStats; signedIn: boolean }) {
  return (
    <section aria-label={`${tab.label} labs`} className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-stone-950/80 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display text-3xl font-black text-white sm:text-4xl">{tab.label}<span className="text-amber-500">.</span></h2>
        <p className="mt-2 max-w-md text-sm text-stone-400">{tab.blurb}</p>
      </div>
      <div className={`grid shrink-0 grid-cols-2 gap-3 ${signedIn ? 'sm:w-72' : 'sm:w-[27rem] sm:grid-cols-3'}`}>
        {signedIn ? <Tile label="Solved">{stats.solved ?? 0}/{stats.total}</Tile> : <Tile label="Questions">{stats.total}</Tile>}
        <Tile label="Free to try">{stats.free}</Tile>
        {!signedIn && <Tile label="Sign in to open">{stats.signInNeeded}</Tile>}
      </div>
    </section>
  );
}

// A ring split by difficulty: the faint part is every question, the bright part what the learner has solved (guests: no bright part).
function ProgressCard({ stats, signedIn, label }: { stats: TabStats; signedIn: boolean; label: string }) {
  const R = 42, C = 2 * Math.PI * R;
  let offset = 0;
  const arcs = (['easy', 'medium', 'hard'] as Difficulty[]).map((d) => {
    const all = stats.total ? (stats.byDifficulty[d].total / stats.total) * C : 0;
    const done = stats.total ? ((stats.byDifficulty[d].solved ?? 0) / stats.total) * C : 0;
    const a = { d, all, done, at: offset };
    offset += all;
    return a;
  });
  return (
    <section aria-label={`${label} progress`} className="rounded-2xl border border-white/10 bg-stone-950/80 p-5" data-testid="labs-progress">
      <h2 className="text-sm font-bold text-white">{label} progress</h2>
      <div className="mt-4 flex items-center gap-5">
        <ul className="flex-1 space-y-2 text-sm">
          {arcs.map(({ d }) => (
            <li key={d} className="flex justify-between font-mono">
              <span className={`font-semibold ${DIFF_TEXT[d]}`}>{DIFF_LABEL[d]}</span>
              <span className="text-stone-300">{signedIn ? `${stats.byDifficulty[d].solved ?? 0}/` : ''}{stats.byDifficulty[d].total}</span>
            </li>
          ))}
        </ul>
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={R} fill="none" stroke="#292524" strokeWidth="7" />
            {arcs.map((a) => a.all > 0 && <circle key={`all-${a.d}`} cx="50" cy="50" r={R} fill="none" stroke={DIFF_STROKE[a.d]} strokeOpacity={0.22} strokeWidth="7" strokeDasharray={`${a.all} ${C}`} strokeDashoffset={-a.at} />)}
            {arcs.map((a) => a.done > 0 && <circle key={`done-${a.d}`} cx="50" cy="50" r={R} fill="none" stroke={DIFF_STROKE[a.d]} strokeWidth="7" strokeDasharray={`${a.done} ${C}`} strokeDashoffset={-a.at} />)}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-black text-white">{signedIn ? stats.solved ?? 0 : stats.total}</span>
            <span className="text-[11px] text-stone-400">{signedIn ? `/${stats.total} solved` : 'questions'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusIcon({ c }: { c: CatalogChallenge }) {
  const s = rowStatus(c);
  if (s === 'solved') return <><CircleCheck aria-hidden className="h-5 w-5 text-emerald-400" /><span className="sr-only">Solved.</span></>;
  if (s === 'tried') return <><CircleDashed aria-hidden className="h-5 w-5 text-amber-400" /><span className="sr-only">Tried.</span></>;
  return <><span aria-hidden className="block h-5 w-5 rounded-full border-2 border-stone-600" /><span className="sr-only">Not started.</span></>;
}

const COLS = 'grid grid-cols-[2.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 px-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_6rem_5rem]';

function TrackTable({ track, signedIn, onLocked }: { track: CatalogTrack; signedIn: boolean; onLocked: () => void }) {
  const p = trackSolved(track);
  return (
    <section id={track.slug} aria-labelledby={`track-${track.slug}`} className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={`track-${track.slug}`} className="text-xl font-bold text-white">{track.title}</h2>
          {track.description && <p className="mt-0.5 text-sm text-stone-400">{track.description}</p>}
        </div>
        {signedIn && (
          <div className="flex items-center gap-2 text-xs text-stone-400" data-testid="track-progress">
            <span className="block h-1.5 w-24 overflow-hidden rounded-full bg-stone-800"><span className="block h-full bg-emerald-400" style={{ width: `${p.total ? (p.solved / p.total) * 100 : 0}%` }} /></span>
            {p.solved} / {p.total} solved
          </div>
        )}
      </div>
      <div className="space-y-4">
        {levelTables(track).map((lv) => {
          const done = lv.challenges.filter((c) => c.solved).length;
          return (
            <div key={lv.level} role="group" aria-label={`${track.title}: ${lv.label}`} data-testid={`level-${lv.level}`} className="overflow-hidden rounded-2xl border border-white/10 bg-stone-950/80">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <span className={`text-sm font-bold ${DIFF_TEXT[lv.level]}`}>{lv.label} <span className="font-normal text-stone-500">· {lv.challenges.length} {lv.challenges.length === 1 ? 'question' : 'questions'}</span></span>
                {signedIn && <span className="text-xs text-stone-400">{done} / {lv.challenges.length} solved</span>}
              </div>
              <div aria-hidden className={`${COLS} border-b border-white/10 py-3 text-[11px] font-bold uppercase tracking-wider text-stone-500`}>
                <span>Status</span><span>Challenge</span><span>Difficulty</span><span className="hidden text-right sm:block">Points</span>
              </div>
              <ol className="divide-y divide-white/5">
                {lv.challenges.map((c) => {
                  const lockedForGuest = !signedIn && !c.open;
                  const inner = (
                    <>
                      <span className="flex"><StatusIcon c={c} /></span>
                      <span className={`min-w-0 font-semibold ${lockedForGuest ? 'text-stone-500' : 'text-white'}`}>
                        <span className="break-words">{c.title}</span>
                        {lockedForGuest && <Lock aria-label="Sign in to open" className="ml-2 inline h-3.5 w-3.5 align-[-2px] text-stone-500" />}
                        {c.open && <span className="ml-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-400">Free to try</span>}
                      </span>
                      <span className={`text-xs font-semibold ${DIFF_TEXT[c.difficulty] ?? ''} ${lockedForGuest ? 'opacity-50' : ''}`}>{DIFF_LABEL[c.difficulty] ?? c.difficulty}</span>
                      <span className="hidden text-right text-xs text-stone-400 sm:block">{c.best !== undefined && !c.solved ? `${c.best} / ${c.points}` : `${c.points} pts`}</span>
                    </>
                  );
                  const cls = `${COLS} w-full py-3.5 text-left text-sm transition-colors hover:bg-white/5`;
                  return (
                    <li key={c.slug}>
                      {lockedForGuest
                        ? <button type="button" className={cls} onClick={onLocked}>{inner}</button>
                        : <Link href={`/labs/${track.slug}/${c.slug}`} className={cls}>{inner}</Link>}
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}
