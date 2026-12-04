import { ArrowRight, X } from 'lucide-react';
import { homeFears, homeJourney } from '@/data/homePage';
import Reveal, { SectionHeading } from './Reveal';

// Section 02 (SCP-138): the method as a journey from novice to confident (What, How, Why, When), the same on every path,
// then the fears a beginner brings, each answered. Replaces the "Sound familiar?" rows, which were written around one course.
export default function Journey() {
  return (
    <section className="w-full pt-28" aria-labelledby="journey">
      <SectionHeading eyebrow="The journey" id="journey" title={<>From &ldquo;I don&apos;t get it&rdquo; <span className="text-stone-500">to &ldquo;I know why it works.&rdquo;</span></>}>
        Every course takes you through the same four steps.
      </SectionHeading>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-20">
        {homeJourney.map((s, i) => {
          const last = i === homeJourney.length - 1;
          return (
            <li key={s.word}>
              <Reveal delay={i * 0.08} className={`h-full rounded-3xl border p-7 flex flex-col gap-4 ${last ? 'border-amber-500/50 bg-amber-500/[0.07]' : 'border-white/10 bg-white/[0.03]'}`}>
                <p className="font-mono text-xs text-stone-500 tracking-[0.2em] uppercase">{String(i + 1).padStart(2, '0')}</p>
                <h3 className={`font-display text-4xl font-bold ${last ? 'text-amber-400' : 'text-white'}`}>{s.word}</h3>
                <p className="italic text-stone-300">&ldquo;{s.feel}&rdquo;</p>
                <p className="text-stone-400 leading-relaxed">{s.text}</p>
              </Reveal>
            </li>
          );
        })}
      </ol>

      <Reveal><h3 className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">Sound familiar?</h3></Reveal>
      <ul className="border-t border-white/10">
        {homeFears.map((row, i) => (
          <li key={row.fear}>
            <Reveal delay={i * 0.06} className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 md:gap-8 items-center py-7 border-b border-white/10">
              <p className="flex gap-3 text-lg md:text-xl text-stone-500"><X size={20} className="mt-1 shrink-0 text-red-400/70" aria-hidden />&ldquo;{row.fear}&rdquo;</p>
              <ArrowRight className="hidden md:block text-amber-500" size={22} aria-hidden />
              <p className="text-xl md:text-2xl font-semibold text-white"><span className="md:hidden text-amber-500 mr-2" aria-hidden>→</span>{row.answer}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
