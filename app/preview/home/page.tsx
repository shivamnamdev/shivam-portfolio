import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import WhatsAppWidget from '@/components/WhatsAppWidget';
import StickyEnrollBar from '@/components/StickyEnrollBar';
import HomeHero from '@/components/home/HomeHero';
import BeforeAfter from '@/components/home/BeforeAfter';
import HowItWorks from '@/components/home/HowItWorks';
import OpenCohorts from '@/components/home/OpenCohorts';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import HomeInstructor from '@/components/home/HomeInstructor';
import PlatformTour from '@/components/home/PlatformTour';
import HomeFaq from '@/components/home/HomeFaq';
import FinalCta from '@/components/home/FinalCta';
import { getCatalog, getSupport } from '@/lib/catalog/catalog';
import { toGridCourse } from '@/lib/catalogCard';
import { pickHomeCohorts } from '@/lib/homeCohorts';
import { isQaFixture } from '@/data/courses';
import { testimonials } from '@/data/testimonials';
import { homeHero } from '@/data/homePage';

export const metadata: Metadata = { title: 'Home page preview | Shivam Academy', robots: { index: false, follow: false } };

// The redesigned home page, admin only until the owner approves it (the guard is app/preview/layout.tsx).
// Section order approved on 2026-12-03; visual direction "personal and bold" chosen the same day (SCP-136). It reads the public catalog, as `/` would.
export default async function HomePreview() {
  const [catalog, support] = await Promise.all([getCatalog(), getSupport()]);
  const { open, upcoming, next } = pickHomeCohorts(catalog, isQaFixture);

  return (
    <div className="relative min-h-screen bg-black flex flex-col selection:bg-amber-500/30 overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)] z-0" />
      <div className="absolute -top-40 left-1/4 w-[min(900px,100vw)] h-[600px] bg-amber-500/10 blur-[160px] rounded-full pointer-events-none z-0" />

      <Navbar />

      <main className="flex-grow flex flex-col max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16 w-full relative z-10">
        {/* Below the fixed navbar, so it is never hidden behind it. */}
        <div data-testid="home-preview-notice" className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm font-semibold px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Preview of the new home page. Only admins can see this page; visitors still see the current home page.</span>
          <Link href="/admin/overview" className="underline text-amber-100">Back to the admin portal</Link>
        </div>

        <HomeHero next={next} />
        <BeforeAfter />
        <HowItWorks />
        <OpenCohorts open={open.map(toGridCourse)} upcomingTitles={upcoming.map((c) => c.title)} whatsappNumber={support.whatsappNumber} />
        <HomeTestimonials items={testimonials} />
        <HomeInstructor />
        <PlatformTour />
        <HomeFaq whatsappNumber={support.whatsappNumber} />
        <FinalCta next={next} />
      </main>

      <Footer />
      <WhatsAppWidget number={support.whatsappNumber} topic="the cohorts" liftOnMobile />
      <StickyEnrollBar targetId="cohorts" ctaLabel={homeHero.primaryCta} />
    </div>
  );
}
