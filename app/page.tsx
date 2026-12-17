import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import WhatsAppWidget from '@/components/WhatsAppWidget';
import StickyEnrollBar from '@/components/StickyEnrollBar';
import HomeIntro from '@/components/home/HomeIntro';
import OpenCohorts from '@/components/home/OpenCohorts';
import LabsShowcase from '@/components/home/LabsShowcase';
import HowItWorks from '@/components/home/HowItWorks';
import HomeTestimonials from '@/components/home/HomeTestimonials';
import HomeFaq from '@/components/home/HomeFaq';
import { getCatalog, getSupport } from '@/lib/catalog/catalog';
import { toGridCourse } from '@/lib/catalogCard';
import { pickHomeCohorts } from '@/lib/homeCohorts';
import { isQaFixture } from '@/data/courses';
import { testimonials } from '@/data/testimonials';
import { homeCta } from '@/data/homePage';

// The home page, product first (SCP-167, mockup approved 2026-12-17): the scroll intro, then what people can buy, proof that it is hands-on,
// how it works, learners and questions. The instructor's story lives on /about. It reads the public catalog, as /courses does; no pricing logic here.
export default async function Home() {
  const [catalog, support] = await Promise.all([getCatalog(), getSupport()]);
  const { recorded, live, upcomingRecorded, upcomingLive, next } = pickHomeCohorts(catalog, isQaFixture);

  return (
    <div className="relative min-h-screen bg-black flex flex-col selection:bg-amber-500/30 overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)] z-0" />
      <div className="absolute -top-40 left-1/4 w-[min(900px,100vw)] h-[600px] bg-amber-500/10 blur-[160px] rounded-full pointer-events-none z-0" />

      <Navbar />

      <main className="flex-grow flex flex-col max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 w-full relative z-10">
        <HomeIntro next={next} />
        <OpenCohorts
          recorded={recorded.map(toGridCourse)}
          live={live.map(toGridCourse)}
          upcomingRecorded={upcomingRecorded.map((c) => c.title)}
          upcomingLive={upcomingLive.map((c) => c.title)}
          whatsappNumber={support.whatsappNumber}
        />
        <LabsShowcase />
        <HowItWorks />
        <HomeTestimonials items={testimonials} />
        <HomeFaq whatsappNumber={support.whatsappNumber} />
      </main>

      <Footer />
      <WhatsAppWidget number={support.whatsappNumber} topic="the courses" liftOnMobile />
      <StickyEnrollBar targetId="courses" ctaLabel={homeCta} />
    </div>
  );
}
