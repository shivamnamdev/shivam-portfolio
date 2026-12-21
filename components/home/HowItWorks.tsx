import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeCta, homeSteps } from '@/data/homePage';
import Reveal, { SectionHeading } from './Reveal';
import StepsPath from './StepsPath';

// The four steps of every course, in order, so they are numbered.
export default function HowItWorks() {
  return (
    <section className="w-full pt-24" aria-labelledby="how-it-works">
      <SectionHeading eyebrow="Method" id="how-it-works" title="How it works">The same four steps in every course.</SectionHeading>
      <StepsPath count={homeSteps.length} />
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {homeSteps.map((s, i) => (
          <li key={s.title}>
            <Reveal delay={i * 0.08} className="hover-lift h-full rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="font-mono text-xs font-bold text-amber-400 mb-2 lg:hidden">{i + 1}</p>
              <h3 className="text-lg font-bold text-white mb-1.5">{s.title}</h3>
              <p className="text-sm text-stone-400 leading-relaxed">{s.text}</p>
            </Reveal>
          </li>
        ))}
      </ol>
      <a href="#courses" className={`mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-full text-[15px] font-bold ${CTA_ENROLL}`}>
        {homeCta} <ArrowRight size={18} />
      </a>
    </section>
  );
}
