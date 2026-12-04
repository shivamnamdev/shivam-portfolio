import { ArrowRight, X } from 'lucide-react';
import { homeBeforeAfter } from '@/data/homePage';
import Reveal, { SectionHeading } from './Reveal';

// Section 02: each pain in the learner's words, set against what the cohort does about it. Rows, not cards.
export default function BeforeAfter() {
  return (
    <section className="w-full pt-28" aria-labelledby="familiar">
      <SectionHeading eyebrow="Sound familiar?" id="familiar" title={<>Tutorials teach you to watch. <span className="text-stone-500">Cohorts teach you to build.</span></>} />
      <div className="hidden md:grid grid-cols-[1fr_auto_1fr] gap-8 pb-4 font-mono text-xs uppercase tracking-[0.2em]">
        <span className="text-stone-500">On your own</span><span /><span className="text-amber-500">In a cohort</span>
      </div>
      <ul className="border-t border-white/10">
        {homeBeforeAfter.map((row, i) => (
          <li key={row.before}>
            <Reveal delay={i * 0.06} className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 md:gap-8 items-center py-7 border-b border-white/10">
              <p className="flex gap-3 text-lg md:text-xl text-stone-500"><X size={20} className="mt-1 shrink-0 text-red-400/70" aria-hidden />{row.before}</p>
              <ArrowRight className="hidden md:block text-amber-500" size={22} aria-hidden />
              <p className="text-xl md:text-2xl font-semibold text-white"><span className="md:hidden text-amber-500 mr-2" aria-hidden>→</span>{row.after}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
