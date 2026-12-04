import { ArrowRight, Check, X } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeFit, homeHero, homeSteps } from '@/data/homePage';

// Section 03: the weekly loop of a cohort (a real sequence, hence the numbers) and who it is for.
export default function HowItWorks() {
  return (
    <section className="w-full py-20" aria-labelledby="how-it-works">
      <p className="font-mono text-xs text-amber-500 tracking-widest mb-3">HOW A COHORT WORKS</p>
      <h2 id="how-it-works" className="text-3xl md:text-5xl font-display font-black text-white mb-12 max-w-3xl [text-wrap:balance]">Every week follows the same loop.</h2>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-16">
        {homeSteps.map((s, i) => (
          <li key={s.title} className="rounded-2xl border border-white/10 bg-[#121212] p-6 flex flex-col gap-3">
            <span className="font-mono text-sm text-amber-500">{String(i + 1).padStart(2, '0')}</span>
            <h3 className="text-lg font-bold text-white">{s.title}</h3>
            <p className="text-sm text-stone-400 leading-relaxed">{s.text}</p>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-8">
          <h3 className="text-xl font-bold text-white mb-5">This is for you if</h3>
          <ul className="flex flex-col gap-4">
            {homeFit.forYou.map((t) => (
              <li key={t} className="flex gap-3 text-stone-300"><Check size={20} className="text-emerald-400 flex-shrink-0 mt-0.5" />{t}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#121212] p-8">
          <h3 className="text-xl font-bold text-white mb-5">Not for you if</h3>
          <ul className="flex flex-col gap-4">
            {homeFit.notForYou.map((t) => (
              <li key={t} className="flex gap-3 text-stone-400"><X size={20} className="text-stone-500 flex-shrink-0 mt-0.5" />{t}</li>
            ))}
          </ul>
        </div>
      </div>

      <a href="#cohorts" className={`inline-flex items-center gap-2 px-7 py-4 rounded-full font-black ${CTA_ENROLL}`}>
        {homeHero.primaryCta} <ArrowRight size={18} />
      </a>
    </section>
  );
}
