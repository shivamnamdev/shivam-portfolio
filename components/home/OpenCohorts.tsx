import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import CourseGrid from '@/components/catalog/CourseGrid';
import type { GridCourse } from '@/lib/catalogCard';
import Reveal, { SectionHeading } from './Reveal';

// Section 04, the conversion point. Cards are the catalog's own (same component and prices as /courses); clicking one opens the course page,
// where the existing enrollment and payment flow takes over. When nothing is open, the "next batch soon" state points to WhatsApp.
export default function OpenCohorts({ open, upcomingTitles, whatsappNumber }: { open: GridCourse[]; upcomingTitles: string[]; whatsappNumber: string }) {
  const waText = encodeURIComponent('Hi Shivam, please tell me when the next batch opens.');
  return (
    <section id="cohorts" className="w-full pt-32 scroll-mt-24" aria-labelledby="open-cohorts">
      <SectionHeading eyebrow="Open for enrollment" id="open-cohorts" title="Pick your cohort.">
        Each card shows the format, duration and price. Open one for the full syllabus and schedule before you enroll.
      </SectionHeading>

      {open.length > 0 ? (
        <Reveal><CourseGrid courses={open} /></Reveal>
      ) : (
        <Reveal>
          <div data-testid="home-no-open-cohort" className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-amber-500/[0.04] to-transparent p-8 md:p-14 grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-10 items-center">
            <div aria-hidden className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/20 blur-[100px]" />
            <div className="relative">
              <p className="font-mono text-xs text-amber-400 tracking-[0.2em] uppercase mb-4">Between batches</p>
              <h3 className="font-display text-3xl md:text-5xl font-bold text-white mb-4 [text-wrap:balance]">The next batch opens soon.</h3>
              <p className="text-lg text-stone-300 max-w-lg">No cohort is taking enrollments today. Message on WhatsApp and you will hear first when one opens.</p>
            </div>
            <div className="relative flex flex-col gap-5">
              {upcomingTitles.length > 0 && (
                <div>
                  <p className="text-sm text-stone-400 mb-3">Coming up</p>
                  <ul className="flex flex-wrap gap-2">
                    {upcomingTitles.map((t) => <li key={t} className="rounded-full border border-white/15 bg-black/40 px-4 py-1.5 text-sm text-white">{t}</li>)}
                  </ul>
                </div>
              )}
              <a href={`https://wa.me/${whatsappNumber}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-full bg-emerald-500 text-black font-bold hover:bg-emerald-400 transition-colors">
                <MessageCircle size={18} /> Get notified on WhatsApp
              </a>
              <Link href="/courses" className="text-center text-sm font-semibold text-stone-300 underline underline-offset-4 decoration-stone-600 hover:text-white">See all courses</Link>
            </div>
          </div>
        </Reveal>
      )}
    </section>
  );
}
