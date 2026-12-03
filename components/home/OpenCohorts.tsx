import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import CourseGrid from '@/components/catalog/CourseGrid';
import type { GridCourse } from '@/lib/catalogCard';

// Section 04, the conversion point. Cards are the catalog's own (same component and prices as /courses); clicking one opens the course page,
// where the existing enrollment and payment flow takes over. When nothing is open, the "next batch soon" state points to WhatsApp.
export default function OpenCohorts({ open, upcomingTitles, whatsappNumber }: { open: GridCourse[]; upcomingTitles: string[]; whatsappNumber: string }) {
  const waText = encodeURIComponent('Hi Shivam, please tell me when the next batch opens.');
  return (
    <section id="cohorts" className="w-full py-20 scroll-mt-24" aria-labelledby="open-cohorts">
      <p className="font-mono text-xs text-amber-500 tracking-widest mb-3">OPEN FOR ENROLLMENT</p>
      <h2 id="open-cohorts" className="text-3xl md:text-5xl font-display font-black text-white mb-4 [text-wrap:balance]">Pick your cohort.</h2>
      <p className="text-stone-400 text-lg mb-12 max-w-2xl">Each card shows the format, duration and price. Open one to see the full syllabus and schedule before you enroll.</p>

      {open.length > 0 ? (
        <CourseGrid courses={open} />
      ) : (
        <div data-testid="home-no-open-cohort" className="rounded-2xl border border-dashed border-white/20 bg-[#121212] p-8 md:p-10 max-w-3xl">
          <h3 className="text-2xl font-bold text-white mb-3">The next batch opens soon.</h3>
          <p className="text-stone-400 mb-2">No cohort is taking enrollments right now. Message on WhatsApp to hear first when one opens.</p>
          {upcomingTitles.length > 0 && <p className="text-stone-500 text-sm mb-6">Coming up: {upcomingTitles.join(', ')}</p>}
          <div className="flex flex-wrap gap-4 mt-6">
            <a href={`https://wa.me/${whatsappNumber}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-emerald-500 text-black font-bold hover:bg-emerald-400 transition-colors">
              <MessageCircle size={18} /> Get notified on WhatsApp
            </a>
            <Link href="/courses" className="inline-flex items-center px-6 py-3 rounded-full border border-white/15 text-white font-bold hover:bg-white/5 transition-colors">See all courses</Link>
          </div>
        </div>
      )}
    </section>
  );
}
