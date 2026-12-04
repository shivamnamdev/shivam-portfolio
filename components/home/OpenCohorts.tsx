import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import CourseGrid from '@/components/catalog/CourseGrid';
import type { GridCourse } from '@/lib/catalogCard';
import { whatsappLink } from '@/lib/homeLinks';
import Reveal, { SectionHeading } from './Reveal';

type Props = { recorded: GridCourse[]; live: GridCourse[]; upcomingRecorded: string[]; upcomingLive: string[]; whatsappNumber: string };

function Pills({ titles }: { titles: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {titles.map((t) => <li key={t} className="rounded-full border border-white/15 bg-black/40 px-4 py-1.5 text-sm text-white">{t}</li>)}
    </ul>
  );
}

function WhatsAppButton({ href, label }: { href: string | null; label: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-emerald-500 text-black font-bold hover:bg-emerald-400 transition-colors w-fit">
      <MessageCircle size={18} aria-hidden /> {label}
    </a>
  );
}

// Section 05, where people pay (SCP-138: recorded first). Cards are the catalog's own (same component and prices as /courses); clicking one
// opens the course page, where the existing enrollment and payment flow takes over. Live cohorts are tentative: no dates are promised here.
export default function OpenCohorts({ recorded, live, upcomingRecorded, upcomingLive, whatsappNumber }: Props) {
  const notifyCourse = whatsappLink(whatsappNumber, 'Hi Shivam, please tell me when the next recorded course opens.');
  const notifyLive = whatsappLink(whatsappNumber, 'Hi Shivam, please tell me when the next live cohort dates are fixed.');
  return (
    <section id="courses" className="w-full pt-32 scroll-mt-24" aria-labelledby="home-courses">
      <SectionHeading eyebrow="Courses" id="home-courses" title="Start where you are.">
        Each card shows the format and the price. Open one for the full syllabus before you enroll.
      </SectionHeading>

      <Reveal className="mb-6 flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-amber-500 text-black px-3 py-1 text-xs font-black tracking-wide">START TODAY</span>
        <h3 className="font-display text-2xl md:text-3xl font-bold text-white">Recorded courses + live doubt sessions</h3>
      </Reveal>
      {recorded.length > 0 ? (
        <Reveal className="mb-20"><CourseGrid courses={recorded} /></Reveal>
      ) : (
        <Reveal className="mb-20">
          <div data-testid="home-no-open-course" className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-amber-500/[0.04] to-transparent p-8 md:p-12 grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-8 items-center">
            <div aria-hidden className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/20 blur-[100px]" />
            <div className="relative">
              <h4 className="font-display text-3xl md:text-4xl font-bold text-white mb-3 [text-wrap:balance]">The first recorded courses open soon.</h4>
              <p className="text-lg text-stone-300 max-w-lg">Message on WhatsApp and you will hear first when one opens.</p>
            </div>
            <div className="relative flex flex-col gap-5">
              {upcomingRecorded.length > 0 && <div><p className="text-sm text-stone-400 mb-3">Coming up</p><Pills titles={upcomingRecorded} /></div>}
              <WhatsAppButton href={notifyCourse} label="Get notified on WhatsApp" />
              <Link href="/courses" className="text-sm font-semibold text-stone-300 underline underline-offset-4 decoration-stone-600 hover:text-white w-fit">See all courses</Link>
            </div>
          </div>
        </Reveal>
      )}

      <Reveal className="mb-6 flex flex-wrap items-center gap-3">
        <span className="rounded-full border border-dashed border-white/25 text-stone-300 px-3 py-1 text-xs font-bold tracking-wide">{live.length > 0 ? 'OPEN NOW' : 'UPCOMING · TENTATIVE'}</span>
        <h3 className="font-display text-2xl md:text-3xl font-bold text-white">Live cohorts</h3>
      </Reveal>
      {live.length > 0 && <Reveal className="mb-8"><CourseGrid courses={live} /></Reveal>}
      <Reveal>
        <div data-testid="home-live-upcoming" className="rounded-3xl border border-dashed border-white/15 bg-white/[0.02] p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-3">
            <p className="text-lg text-stone-300 max-w-xl">Live cohorts run from time to time. Dates stay tentative until they are announced.</p>
            {upcomingLive.length > 0 && <Pills titles={upcomingLive} />}
          </div>
          <WhatsAppButton href={notifyLive} label="Tell me when dates are fixed" />
        </div>
      </Reveal>
    </section>
  );
}
