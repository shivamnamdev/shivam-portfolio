import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero } from '@/data/homePage';
import type { NextCohort } from '@/lib/homeCohorts';

// Section 01 of the redesigned home page. id="hero" lets StickyEnrollBar hide itself while the hero is on screen.
export default function HomeHero({ next }: { next: NextCohort | null }) {
  return (
    <section id="hero" className="w-full grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-12 items-center pt-8 pb-20">
      <div className="flex flex-col items-start min-w-0">
        {next && (
          <Link href={`/courses/${next.slug}`} data-testid="home-next-cohort" className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-sm text-amber-200 font-medium mb-8 hover:border-amber-400 transition-colors">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </span>
            Enrolling now: {next.title}{next.statusText ? ` · ${next.statusText}` : ''}
          </Link>
        )}
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display font-black tracking-tight text-white leading-[1.05] mb-6 [text-wrap:balance]">
          {homeHero.headline}
        </h1>
        <p className="text-lg text-stone-400 leading-relaxed max-w-xl mb-10">{homeHero.subline}</p>
        <div className="flex flex-wrap gap-4">
          <a href="#cohorts" className={`inline-flex items-center gap-2 px-7 py-4 rounded-full font-black ${CTA_ENROLL}`}>
            {homeHero.primaryCta} <ArrowRight size={18} />
          </a>
          <Link href="/courses" className="inline-flex items-center px-7 py-4 rounded-full border border-white/15 text-white font-bold hover:bg-white/5 transition-colors">
            {homeHero.secondaryCta}
          </Link>
        </div>
      </div>

      {/* A lab moment: the technical signal of the page. Static markup, not a live editor. */}
      <div className="min-w-0 rounded-2xl border border-white/10 bg-[#0d1117] overflow-hidden shadow-2xl" aria-label="Example of a Python lab">
        <div className="h-10 bg-[#161b22] border-b border-stone-800 flex items-center px-4 gap-2">
          <span className="w-3 h-3 rounded-full bg-red-500/80" />
          <span className="w-3 h-3 rounded-full bg-amber-500/80" />
          <span className="w-3 h-3 rounded-full bg-green-500/80" />
          <span className="ml-2 text-stone-500 text-xs font-mono">lab_03_loops.py</span>
          <span className="ml-auto text-[10px] font-mono text-green-400 border border-green-400/30 bg-green-400/10 px-2 py-0.5 rounded-full">RUNS IN YOUR BROWSER</span>
        </div>
        <pre className="p-6 font-mono text-sm leading-relaxed text-stone-300 overflow-x-auto"><code>
<span className="text-purple-400">for</span> day <span className="text-purple-400">in</span> <span className="text-blue-400">range</span>(<span className="text-amber-400">1</span>, <span className="text-amber-400">4</span>):{'\n'}
{'    '}<span className="text-blue-400">print</span>(<span className="text-green-400">f&quot;Day {'{'}day{'}'}: wrote code, not notes&quot;</span>){'\n'}
</code></pre>
        <div className="border-t border-stone-800 px-6 py-4 font-mono text-sm">
          <p className="text-stone-500 text-xs mb-2">OUTPUT</p>
          <p className="text-stone-300">Day 1: wrote code, not notes</p>
          <p className="text-stone-300">Day 2: wrote code, not notes</p>
          <p className="text-stone-300">Day 3: wrote code, not notes</p>
          <p className="text-green-400 mt-3">✓ All checks passed</p>
        </div>
      </div>
    </section>
  );
}
