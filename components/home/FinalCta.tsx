import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero } from '@/data/homePage';
import type { NextCohort } from '@/lib/homeCohorts';
import Reveal from './Reveal';

// The last call, from the instructor, naming the first open course when there is one.
export default function FinalCta({ next }: { next: NextCohort | null }) {
  return (
    <Reveal className="w-full mt-32 mb-10">
      <section className="relative overflow-hidden rounded-[2rem] border border-amber-500/30 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.25),transparent_65%)] px-6 py-20 md:py-24 text-center flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- static asset, sized by CSS */}
        <img src="/shivam.png" alt="" aria-hidden className="w-20 h-20 rounded-full object-cover object-[50%_22%] border-2 border-amber-500 mb-8" />
        <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight text-white mb-5 max-w-3xl leading-[1.02] [text-wrap:balance]">You don&apos;t need to be good to start. You get good by starting.</h2>
        <p className="text-lg text-stone-300 mb-10 max-w-xl">
          {next ? `${next.title} is open${next.statusText ? ` · ${next.statusText}` : ''}.` : 'New courses open soon. See what is coming, or ask to hear first.'}
        </p>
        <a href="#courses" className={`inline-flex items-center gap-2 px-9 py-4 rounded-full text-lg font-black ${CTA_ENROLL}`}>
          {homeHero.primaryCta} <ArrowRight size={20} />
        </a>
      </section>
    </Reveal>
  );
}
