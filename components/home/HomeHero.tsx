import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero, homeProof } from '@/data/homePage';
import { introVideoEmbed } from '@/lib/homeVideo';
import type { NextCohort } from '@/lib/homeCohorts';
import HeroVideo from './HeroVideo';
import Reveal from './Reveal';

// Section 01: the instructor's face, a promise that answers the beginner's fear (SCP-138) and the proof strip. id="hero" lets StickyEnrollBar hide while it is on screen.
// The photo has a black studio background, so it fades straight into the page on every edge that meets text (top and bottom on phones,
// plus the left on large screens); the crop also hides the corner mark of the source image.
const fade = [
  '[-webkit-mask-image:linear-gradient(to_bottom,transparent,black_18%,black_70%,transparent)]',
  '[mask-image:linear-gradient(to_bottom,transparent,black_18%,black_70%,transparent)]',
  'lg:[-webkit-mask-image:linear-gradient(to_right,transparent,black_30%),linear-gradient(to_bottom,transparent,black_15%,black_72%,transparent)]',
  'lg:[mask-image:linear-gradient(to_right,transparent,black_30%),linear-gradient(to_bottom,transparent,black_15%,black_72%,transparent)]',
  'lg:[-webkit-mask-composite:source-in] lg:[mask-composite:intersect]',
].join(' ');

export default function HomeHero({ next }: { next: NextCohort | null }) {
  const video = introVideoEmbed(homeHero.videoUrl);
  return (
    <section id="hero" className="relative w-full">
      <div className="relative grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] items-center min-h-[620px]">
        {/* Photo: under the text on phones, to the right on large screens */}
        <div className="relative order-1 lg:order-2 h-[380px] sm:h-[460px] lg:h-[640px] -mx-4 sm:-mx-6 lg:mx-0">
          <div className={`absolute inset-0 ${fade}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static asset, sized by CSS; same tag as InstructorStory */}
            <img src="/shivam.png" alt="Shivam Namdev" className="w-full h-full object-cover object-[50%_18%]" />
            {/* Warm glow behind the photo, inside the faded area so its box edges never show */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,rgba(245,158,11,0.18),transparent_60%)] mix-blend-screen pointer-events-none" />
          </div>
          <div className="absolute left-4 sm:left-6 lg:left-[18%] bottom-6 flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-black/60 backdrop-blur-md border border-white/10 px-4 py-2.5">
              <p className="text-white font-bold leading-tight">{homeHero.nameTag.name}</p>
              <p className="text-xs text-stone-400">{homeHero.nameTag.role}</p>
            </div>
            {video && <HeroVideo embedUrl={video} label={homeHero.secondaryCta} />}
          </div>
        </div>

        {/* Promise */}
        <Reveal className="relative z-10 order-2 lg:order-1 flex flex-col items-start pt-8 lg:pt-0 lg:pr-6 min-w-0">
          <p className="font-mono text-xs text-stone-400 tracking-[0.2em] uppercase mb-6">{homeHero.eyebrow}</p>
          <h1 className="font-display font-bold tracking-tight text-white text-[2.75rem] leading-[0.98] sm:text-6xl lg:text-7xl xl:text-[5.25rem] mb-7 [text-wrap:balance]">
            {homeHero.headlineLead}{' '}
            <span className="relative inline-block text-amber-400">
              {homeHero.headlineHighlight}
              <svg aria-hidden viewBox="0 0 300 18" preserveAspectRatio="none" className="absolute left-0 -bottom-2 w-full h-3 text-amber-500/80">
                <path d="M2 14 C 80 2, 200 2, 298 10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p className="text-lg md:text-xl text-stone-300 leading-relaxed max-w-xl mb-9">{homeHero.subline}</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#courses" className={`inline-flex items-center gap-2 px-8 py-4 rounded-full text-lg font-black ${CTA_ENROLL}`}>
              {homeHero.primaryCta} <ArrowRight size={20} />
            </a>
            <Link href="/courses" className="inline-flex items-center px-7 py-4 rounded-full border border-white/15 text-white font-bold hover:bg-white/5 transition-colors">{homeHero.secondaryLink}</Link>
          </div>
          {next && (
            <Link href={`/courses/${next.slug}`} data-testid="home-next-cohort" className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-sm text-stone-200 hover:border-emerald-400">
              <span className="relative flex h-2.5 w-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" /></span>
              Open now: <span className="font-semibold text-white">{next.title}</span>{next.statusText ? ` · ${next.statusText}` : ''}
            </Link>
          )}
        </Reveal>
      </div>

      {/* Proof strip */}
      <Reveal delay={0.15}>
        <dl className="mt-10 lg:mt-0 grid grid-cols-2 md:grid-cols-4 gap-y-6 py-6 border-y border-white/10">
          {homeProof.map((p) => (
            <div key={p.label} className="md:px-8 md:first:pl-0 md:border-l md:first:border-l-0 border-white/10">
              <dt className="sr-only">{p.label}</dt>
              <dd className="font-display text-3xl md:text-4xl font-bold text-white">{p.value}</dd>
              <dd className="text-sm text-stone-400 mt-1">{p.label}</dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}
