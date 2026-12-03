import { ArrowRight, Quote } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero } from '@/data/homePage';
import type { Testimonial } from '@/data/testimonials';

// Section 05. A card leads with the learner's result when one is recorded (headline), then the quote and the person.
export default function HomeTestimonials({ items }: { items: Testimonial[] }) {
  if (items.length === 0) return null;
  return (
    <section className="w-full py-20" aria-labelledby="learners-say">
      <p className="font-mono text-xs text-amber-500 tracking-widest mb-3">FROM PAST BATCHES</p>
      <h2 id="learners-say" className="text-3xl md:text-5xl font-display font-black text-white mb-12 [text-wrap:balance]">What learners say</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {items.map((t) => (
          <figure key={t.name} className="relative rounded-2xl border border-white/10 bg-[#121212] p-8 flex flex-col gap-5">
            <Quote size={36} className="text-amber-500/20 absolute top-6 right-6" aria-hidden />
            {t.headline && <p className="text-lg font-bold text-white pr-10">{t.headline}</p>}
            <blockquote className="text-stone-300 leading-relaxed pr-6">&ldquo;{t.text}&rdquo;</blockquote>
            <figcaption className="mt-auto flex items-center gap-4">
              <span className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold" aria-hidden>{t.name.charAt(0)}</span>
              <span>
                <span className="block font-bold text-white">{t.name}</span>
                <span className="block text-xs text-stone-500">{t.role}{t.batch ? ` · ${t.batch}` : ''}</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <a href="#cohorts" className={`inline-flex items-center gap-2 px-7 py-4 rounded-full font-black ${CTA_ENROLL}`}>
        {homeHero.primaryCta} <ArrowRight size={18} />
      </a>
    </section>
  );
}
