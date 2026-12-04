import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import WhatsAppWidget from '@/components/WhatsAppWidget';
import StickyEnrollBar from '@/components/StickyEnrollBar';
import HomeHero from '@/components/home/HomeHero';
import Journey from '@/components/home/Journey';
import LearningPaths from '@/components/home/LearningPaths';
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

// The home page (SCP-136): the platform's vision for a beginner who fears they "aren't good at tech", the What-How-Why-When journey,
// the learning paths, then the courses, recorded first (SCP-138, wireframe draft 2 approved 2026-12-04, docs/blast/task_plan.md).
// It reads the public catalog, as /courses does; no pricing logic here.
export default async function Home() {
  const [catalog, support] = await Promise.all([getCatalog(), getSupport()]);
  const { recorded, live, upcomingRecorded, upcomingLive, next } = pickHomeCohorts(catalog, isQaFixture);

  return (
    <div className="relative min-h-screen bg-black flex flex-col selection:bg-amber-500/30 overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)] z-0" />
      <div className="absolute -top-40 left-1/4 w-[min(900px,100vw)] h-[600px] bg-amber-500/10 blur-[160px] rounded-full pointer-events-none z-0" />

      <Navbar />

      <main className="flex-grow flex flex-col max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16 w-full relative z-10">
        <HomeHero next={next} />
        <Journey />
        <LearningPaths whatsappNumber={support.whatsappNumber} />
        <HowItWorks />
        <OpenCohorts
          recorded={recorded.map(toGridCourse)}
          live={live.map(toGridCourse)}
          upcomingRecorded={upcomingRecorded.map((c) => c.title)}
          upcomingLive={upcomingLive.map((c) => c.title)}
          whatsappNumber={support.whatsappNumber}
        />
        <HomeTestimonials items={testimonials} />
        <HomeInstructor />
        <PlatformTour />
        <HomeFaq whatsappNumber={support.whatsappNumber} />
        <FinalCta next={next} />
      </main>

      <Footer />
      <WhatsAppWidget number={support.whatsappNumber} topic="the courses" liftOnMobile />
      <StickyEnrollBar targetId="courses" ctaLabel={homeHero.primaryCta} />
    </div>
  );
}
