import { ArrowRight } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeHero } from '@/data/homePage';
import type { NextCohort } from '@/lib/homeCohorts';

// Section 08b: the last call to enroll, naming the next cohort when one is open.
export default function FinalCta({ next }: { next: NextCohort | null }) {
  return (
    <section className="w-full my-20 rounded-3xl border border-amber-500/20 bg-gradient-to-b from-amber-500/10 to-transparent px-6 py-16 text-center flex flex-col items-center">
      <h2 className="text-3xl md:text-5xl font-display font-black text-white mb-4 max-w-2xl [text-wrap:balance]">Stop collecting tutorials. Start writing code.</h2>
      <p className="text-stone-400 text-lg mb-10 max-w-xl">
        {next ? `${next.title} is open for enrollment${next.statusText ? ` · ${next.statusText}` : ''}.` : 'The next batch opens soon. See the courses or ask to be told when it opens.'}
      </p>
      <a href="#cohorts" className={`inline-flex items-center gap-2 px-8 py-4 rounded-full font-black ${CTA_ENROLL}`}>
        {homeHero.primaryCta} <ArrowRight size={18} />
      </a>
    </section>
  );
}
