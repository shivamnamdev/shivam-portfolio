import Link from 'next/link';
import { ArrowUpRight, Bell } from 'lucide-react';
import { homePaths } from '@/data/homePage';
import { whatsappLink } from '@/lib/homeLinks';
import Reveal, { SectionHeading } from './Reveal';

// Section 03 (SCP-138): the whole platform, honestly. A path is "Available" only when it has a course today (data/homePage.ts);
// the others say "Coming next" and offer a WhatsApp message instead of a date. Nothing is stored.
export default function LearningPaths({ whatsappNumber }: { whatsappNumber: string }) {
  return (
    <section id="paths" className="w-full pt-32 scroll-mt-24" aria-labelledby="learning-paths">
      <SectionHeading eyebrow="Learning paths" id="learning-paths" title="Pick where you want to go.">
        Start with what is open today. The other paths are being built; ask to hear when yours opens.
      </SectionHeading>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {homePaths.map((p, i) => {
          const available = p.status === 'available';
          const notify = available ? null : whatsappLink(whatsappNumber, `Hi Shivam, please tell me when the ${p.title} path opens.`);
          return (
            <li key={p.id} data-testid={`home-path-${p.id}`}>
              <Reveal delay={(i % 4) * 0.06} className={`h-full rounded-3xl p-6 flex flex-col gap-3 ${available ? 'border border-amber-500/40 bg-gradient-to-br from-amber-500/[0.10] to-transparent' : 'border border-dashed border-white/15 bg-white/[0.02]'}`}>
                <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${available ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-stone-400'}`}>{available ? 'Available' : 'Coming next'}</span>
                <h3 className="font-display text-2xl font-bold text-white">{p.title}</h3>
                <p className="text-stone-400 flex-1">{p.topics}</p>
                {available ? (
                  <Link href="/courses" className="inline-flex items-center gap-1.5 font-bold text-amber-400 hover:text-amber-300" aria-label={`See ${p.title} courses`}>
                    See courses <ArrowUpRight size={16} aria-hidden />
                  </Link>
                ) : notify ? (
                  <a href={notify} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-300 hover:text-white" aria-label={`Tell me when ${p.title} opens`}>
                    <Bell size={15} aria-hidden /> Tell me when it opens
                  </a>
                ) : null}
              </Reveal>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
