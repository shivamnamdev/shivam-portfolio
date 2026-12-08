import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { loadPreviewCatalog } from '@/lib/labs/learnerStore';
import type { PreviewTrack } from '@/lib/labs/preview';

// /preview/labs: /labs as learners will see it, with every draft track and challenge too, each marked with why learners do not see it
// (docs/architecture/labs-import-and-preview.md section 4). Admin only (see ../layout.tsx). Read-only.
const DIFF: Record<string, string> = { easy: 'text-emerald-400', medium: 'text-amber-400', hard: 'text-red-400' };
const BADGE: Record<string, string> = { published: 'bg-emerald-500/15 text-emerald-300', draft: 'bg-white/10 text-stone-300', archived: 'bg-red-500/10 text-red-300' };
const Badge = ({ status }: { status: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${BADGE[status] ?? BADGE.draft}`}>{status}</span>;

export default async function PreviewLabs() {
  let tracks: PreviewTrack[] = [];
  let failed = false;
  try { tracks = await loadPreviewCatalog(); } catch (e) { console.error('labs preview failed:', e); failed = true; }
  const liveTracks = tracks.filter((t) => t.live).length;
  return (
    <div className="relative flex min-h-screen flex-col bg-black">
      <Navbar />
      <main className="relative z-10 mx-auto w-full max-w-5xl flex-grow px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-black text-white md:text-6xl">Labs</h1>
        <p data-testid="preview-intro" className="mt-4 max-w-2xl text-amber-300">
          Learner preview: only you can see this. It lists every track and challenge, drafts included. Anything learners do not see on /labs says why. Opening a challenge shows its draft; nothing you do there is saved.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <span className="text-stone-400">{liveTracks} of {tracks.length} tracks are on /labs now.</span>
          <Link href="/admin/labs" className="font-semibold text-stone-300 underline hover:text-white">Back to the admin portal</Link>
        </div>
        {failed && <p role="alert" className="mt-8 text-red-400">The labs could not be loaded. Try again in a minute.</p>}
        {!failed && tracks.length === 0 && <p data-testid="preview-empty" className="mt-8 text-stone-400">No lab tracks yet. Create or import some in the admin portal.</p>}
        <div className="mt-10 space-y-8">
          {tracks.map((t) => (
            <section key={t.slug} id={t.slug} aria-labelledby={`track-${t.slug}`} className={`rounded-2xl border p-5 sm:p-6 ${t.live ? 'border-white/10 bg-stone-950/80' : 'border-dashed border-white/20 bg-stone-950/40'}`}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 id={`track-${t.slug}`} className="text-2xl font-bold text-white">{t.title}</h2>
                <Badge status={t.status} />
              </div>
              {t.note && <p role="note" className="mt-2 text-sm text-amber-200">{t.note}</p>}
              {t.challenges.length === 0
                ? <p className="mt-4 text-sm text-stone-500">No challenges yet.</p>
                : (
                  <ol className="mt-4 divide-y divide-white/5">
                    {t.challenges.map((c, i) => (
                      <li key={c.slug}>
                        <Link href={`/preview/labs/${t.slug}/${c.slug}`} className={`flex w-full flex-wrap items-center gap-3 rounded-lg px-2 py-3 text-left text-sm hover:bg-white/5 ${c.live ? '' : 'opacity-80'}`}>
                          <span className="w-6 text-right text-xs text-stone-500">{i + 1}</span>
                          <span className="min-w-0 flex-1 font-semibold text-white">{c.title}
                            {c.open && <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-400">Free to try</span>}
                            {c.note && <span className="block text-xs font-normal text-amber-200">{c.note}</span>}
                          </span>
                          {c.failing && <span data-testid="preview-failing" className="text-xs font-semibold text-red-300">{c.failing}</span>}
                          <Badge status={c.status} />
                          <span className={`hidden text-xs font-semibold capitalize sm:inline ${DIFF[c.difficulty] ?? ''}`}>{c.difficulty}</span>
                          <span className="text-xs text-stone-400">{c.points} pts</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
