'use client';
// /labs: every published Python track and its challenges (docs/architecture/open-labs.md sections 3 and 15).
// Guests may open the one "Free to try" challenge of each track; any other challenge opens the sign-in dialog.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import SignInDialog from '@/components/labs/SignInDialog';
import { useGuestClaim } from '@/components/labs/useGuestClaim';
import type { CatalogTrack } from '@/lib/labs/learner';

const DIFF: Record<string, string> = { easy: 'text-emerald-400', medium: 'text-amber-400', hard: 'text-red-400' };

export default function LabsPage() {
  const [tracks, setTracks] = useState<CatalogTrack[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/labs/tracks').then((r) => r.json()).then((j) => {
      if (!j?.success) throw new Error(j?.error || 'failed');
      setTracks(j.data); setSignedIn(!!j.signedIn);
    }).catch(() => setError('The labs could not be loaded. Try again in a minute.'));
  }, []);
  useEffect(load, [load]);
  const claimed = useGuestClaim(load);
  // "Practice this course" links to /labs#{track}: the tracks arrive after the first paint, so scroll to the named one once they are shown.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (tracks && id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [tracks]);

  return (
    <div className="relative flex min-h-screen flex-col bg-black">
      <Navbar />
      <main className="relative z-10 mx-auto w-full max-w-5xl flex-grow px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-black text-white md:text-6xl">Labs</h1>
        <p className="mt-4 max-w-2xl text-stone-400">Practise with small coding challenges. Run your code against the sample tests, then submit it against every test. One question of each lab is free to try without an account.</p>
        {claimed && <p role="status" className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{claimed}</p>}
        {error && <p role="alert" className="mt-8 text-red-400">{error}</p>}
        {!tracks && !error && <p className="mt-8 text-stone-500">Loading labs…</p>}
        {tracks && tracks.length === 0 && <p className="mt-8 text-stone-400">No labs are published yet. Come back soon.</p>}
        <div className="mt-10 space-y-8">
          {tracks?.map((t) => (
            <section key={t.slug} id={t.slug} aria-labelledby={`track-${t.slug}`} className="scroll-mt-24 rounded-2xl border border-white/10 bg-stone-950/80 p-5 sm:p-6">
              <h2 id={`track-${t.slug}`} className="text-2xl font-bold text-white">{t.title}</h2>
              {t.description && <p className="mt-1 text-sm text-stone-400">{t.description}</p>}
              <ol className="mt-4 divide-y divide-white/5">
                {t.challenges.map((c, i) => {
                  const lockedForGuest = !signedIn && !c.open;
                  const inner = (
                    <>
                      <span className="w-6 text-right text-xs text-stone-500">{i + 1}</span>
                      <span className="flex-1 font-semibold text-white">{c.title}
                        {c.open && <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-400">Free to try</span>}
                      </span>
                      <span className={`hidden text-xs font-semibold capitalize sm:inline ${DIFF[c.difficulty] ?? ''}`}>{c.difficulty}</span>
                      <span className="text-xs text-stone-400">{c.solved ? <span className="font-bold text-emerald-400">Solved</span> : c.best !== undefined ? `${c.best} / ${c.points}` : `${c.points} pts`}</span>
                      {lockedForGuest && <span aria-label="Sign in to open" className="text-stone-500">🔒</span>}
                    </>
                  );
                  const cls = 'flex w-full items-center gap-3 py-3 text-left text-sm hover:bg-white/5 rounded-lg px-2';
                  return (
                    <li key={c.slug}>
                      {lockedForGuest
                        ? <button type="button" className={cls} onClick={() => setLocked(t.slug)}>{inner}</button>
                        : <Link href={`/labs/${t.slug}/${c.slug}`} className={cls}>{inner}</Link>}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </main>
      <Footer />
      <SignInDialog open={!!locked} onClose={() => setLocked(null)} returnTo="/labs" />
    </div>
  );
}
