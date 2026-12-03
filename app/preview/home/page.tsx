import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import WhatsAppWidget from '@/components/WhatsAppWidget';
import PainPoints from '@/components/PainPoints';
import InstructorStory from '@/components/InstructorStory';
import FAQ from '@/components/FAQ';
import StickyEnrollBar from '@/components/StickyEnrollBar';
import HomeHero from '@/components/home/HomeHero';
import HowItWorks from '@/components/home/HowItWorks';
import OpenCohorts from '@/components/home/OpenCohorts';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import PlatformTour from '@/components/home/PlatformTour';
import FinalCta from '@/components/home/FinalCta';
import { getCatalog, getSupport } from '@/lib/catalog/catalog';
import { toGridCourse } from '@/lib/catalogCard';
import { pickHomeCohorts } from '@/lib/homeCohorts';
import { isQaFixture } from '@/data/courses';
import { testimonials } from '@/data/testimonials';
import { homeFaq, homeHero, homePains } from '@/data/homePage';

export const metadata: Metadata = { title: 'Home page preview | Shivam Academy', robots: { index: false, follow: false } };

// The redesigned home page, admin only until the owner approves it (the guard is app/preview/layout.tsx).
// Section order approved by the owner on 2026-12-03 (docs/blast/task_plan.md). It reads the public catalog, the same data as `/` would.
export default async function HomePreview() {
  const [catalog, support] = await Promise.all([getCatalog(), getSupport()]);
  const { open, upcoming, next } = pickHomeCohorts(catalog, isQaFixture);

  return (
    <div className="relative min-h-screen bg-black flex flex-col selection:bg-amber-500/30">
      <div className="absolute inset-0 bg-grid-pattern z-0 opacity-60" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(800px,100vw)] h-[500px] bg-amber-500/15 blur-[150px] rounded-full pointer-events-none z-0" />

      <Navbar />

      <main className="flex-grow flex flex-col max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-24 w-full relative z-10">
        {/* Below the fixed navbar, so it is never hidden behind it. */}
        <div data-testid="home-preview-notice" className="rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm font-semibold px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Preview of the new home page. Only admins can see this page; visitors still see the current home page.</span>
          <Link href="/admin/overview" className="underline text-amber-100">Back to the admin portal</Link>
        </div>

        {/* 01 */}
        <HomeHero next={next} />

        {/* 02 */}
        <section className="w-full pt-12" aria-labelledby="familiar">
          <p className="font-mono text-xs text-amber-500 tracking-widest mb-3">SOUND FAMILIAR?</p>
          <h2 id="familiar" className="text-3xl md:text-5xl font-display font-black text-white max-w-3xl [text-wrap:balance]">Tutorials teach you to watch. Cohorts teach you to build.</h2>
          <PainPoints painPoints={homePains} />
        </section>

        {/* 03 */}
        <HowItWorks />

        {/* 04 */}
        <OpenCohorts open={open.map(toGridCourse)} upcomingTitles={upcoming.map((c) => c.title)} whatsappNumber={support.whatsappNumber} />

        {/* 05 */}
        <HomeTestimonials items={testimonials} />

        {/* 06 */}
        <InstructorStory />

        {/* 07 */}
        <PlatformTour />

        {/* 08 */}
        <FAQ items={homeFaq} />
        <FinalCta next={next} />
      </main>

      <Footer />
      <WhatsAppWidget number={support.whatsappNumber} topic="the cohorts" liftOnMobile />
      <StickyEnrollBar targetId="cohorts" ctaLabel={homeHero.primaryCta} />
    </div>
  );
}
