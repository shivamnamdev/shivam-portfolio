import { ArrowRight, Check, Minus } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeFit, homeHero, homeSteps } from '@/data/homePage';
import Reveal, { SectionHeading } from './Reveal';

// Section 04: the steps of every course as a timeline (a real sequence, hence the numbers), then who it is for. Recorded first (SCP-138).
export default function HowItWorks() {
  return (
    <section className="w-full pt-32" aria-labelledby="how-it-works">
      <SectionHeading eyebrow="How every course works" id="how-it-works" title="Watch, practise, ask, finish." />

      <ol className="relative grid grid-cols-1 lg:grid-cols-5 gap-10 lg:gap-6 mb-24">
        <span aria-hidden className="hidden lg:block absolute top-6 left-6 right-6 h-px bg-gradient-to-r from-amber-500 via-amber-500/40 to-amber-500/10" />
        <span aria-hidden className="lg:hidden absolute top-6 bottom-6 left-6 w-px bg-gradient-to-b from-amber-500 via-amber-500/40 to-amber-500/10" />
        {homeSteps.map((s, i) => (
          <li key={s.title} className="relative">
            <Reveal delay={i * 0.08} className="flex lg:flex-col gap-5 lg:gap-6">
              <span className="relative z-10 shrink-0 w-12 h-12 rounded-full bg-black border-2 border-amber-500 flex items-center justify-center font-mono text-sm font-bold text-amber-400">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3 className="text-xl font-bold text-white mb-2">{s.title}</h3>
                <p className="text-stone-400 leading-relaxed">{s.text}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>

      <Reveal className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr] gap-12 md:gap-16 rounded-3xl bg-gradient-to-br from-white/[0.06] to-white/[0.01] border border-white/10 p-8 md:p-12">
        <div>
          <h3 className="font-display text-2xl md:text-3xl font-bold text-white mb-6">This is for you if</h3>
          <ul className="flex flex-col gap-4">
            {homeFit.forYou.map((t) => (
              <li key={t} className="flex gap-3 text-lg text-stone-200"><span className="mt-1 w-6 h-6 shrink-0 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center"><Check size={15} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <div className="md:border-l md:border-white/10 md:pl-16">
          <h3 className="font-display text-2xl md:text-3xl font-bold text-stone-400 mb-6">Not for you if</h3>
          <ul className="flex flex-col gap-4">
            {homeFit.notForYou.map((t) => (
              <li key={t} className="flex gap-3 text-lg text-stone-400"><span className="mt-1 w-6 h-6 shrink-0 rounded-full bg-white/5 text-stone-500 flex items-center justify-center"><Minus size={15} /></span>{t}</li>
            ))}
          </ul>
          <a href="#courses" className={`mt-10 inline-flex items-center gap-2 px-7 py-4 rounded-full font-black ${CTA_ENROLL}`}>
            {homeHero.primaryCta} <ArrowRight size={18} />
          </a>
        </div>
      </Reveal>
    </section>
  );
}
