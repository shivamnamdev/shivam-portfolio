import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero } from '@/data/homePage';
import type { Testimonial } from '@/data/testimonials';
import Reveal, { SectionHeading } from './Reveal';

function Person({ t, large = false }: { t: Testimonial; large?: boolean }) {
  return (
    <figcaption className="flex items-center gap-4">
      <span className={`${large ? 'w-12 h-12 text-lg' : 'w-10 h-10'} rounded-full bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-black font-bold`} aria-hidden>{t.name.charAt(0)}</span>
      <span>
        <span className="block font-bold text-white">{t.name}</span>
        <span className="block text-sm text-stone-400">{t.role}{t.batch ? ` · ${t.batch}` : ''}</span>
      </span>
    </figcaption>
  );
}

// Section 06: the first testimonial large, the rest beside it. A card leads with where the learner started (startedAs, SCP-138) and the result (headline) when recorded.
export default function HomeTestimonials({ items }: { items: Testimonial[] }) {
  if (items.length === 0) return null;
  const [featured, ...rest] = items;
  return (
    <section className="w-full pt-32" aria-labelledby="learners-say">
      <SectionHeading eyebrow="From past learners" id="learners-say" title="They started where you are." />
      <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6 mb-12">
        <Reveal className="h-full">
          <figure className="h-full rounded-3xl bg-amber-500 text-black p-8 md:p-12 flex flex-col justify-between gap-10">
            <span className="font-display text-8xl leading-none -mb-10 opacity-30" aria-hidden>&ldquo;</span>
            {featured.startedAs && <p className="font-mono text-xs uppercase tracking-[0.2em] text-black/70">Started as · {featured.startedAs}</p>}
            {featured.headline && <p className="font-display text-2xl font-bold">{featured.headline}</p>}
            <blockquote className="font-display text-3xl md:text-4xl font-bold leading-tight [text-wrap:balance]">{featured.text}</blockquote>
            <figcaption className="flex items-center gap-4">
              <span className="w-12 h-12 rounded-full bg-black text-amber-400 flex items-center justify-center font-bold text-lg" aria-hidden>{featured.name.charAt(0)}</span>
              <span>
                <span className="block font-bold">{featured.name}</span>
                <span className="block text-sm text-black/70">{featured.role}{featured.batch ? ` · ${featured.batch}` : ''}</span>
              </span>
            </figcaption>
          </figure>
        </Reveal>
        <div className="flex flex-col gap-6">
          {rest.map((t, i) => (
            <Reveal key={t.name} delay={0.1 + i * 0.08} className="flex-1">
              <figure className="h-full rounded-3xl border border-white/10 bg-white/[0.03] p-8 flex flex-col justify-between gap-6">
                {t.startedAs && <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-400">Started as · {t.startedAs}</p>}
                {t.headline && <p className="font-bold text-white">{t.headline}</p>}
                <blockquote className="text-xl text-stone-200 leading-relaxed">&ldquo;{t.text}&rdquo;</blockquote>
                <Person t={t} />
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
      <a href="#courses" className={`inline-flex items-center gap-2 px-7 py-4 rounded-full font-black ${CTA_ENROLL}`}>
        {homeHero.primaryCta} <ArrowRight size={18} />
      </a>
    </section>
  );
}
