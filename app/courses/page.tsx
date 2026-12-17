import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { isQaFixture } from "@/data/courses";
import { getCatalog, getSupport } from "@/lib/catalog/catalog";
import Banners from "@/components/Banners";
import CoursesShowcase from "@/components/catalog/CoursesShowcase";
import Reveal from "@/components/home/Reveal";
import { toGridCourse } from "@/lib/catalogCard";
import { whatsappLink } from "@/lib/homeLinks";

// SCP-162: the catalog as three tabs with connected step tiles, then the free labs and help choosing. Courses and prices come from the catalog as before.
export default async function CoursesPage() {
  const [catalog, support] = await Promise.all([getCatalog(), getSupport()]);
  const ask = whatsappLink(support.whatsappNumber, "Hi Shivam, can you help me pick where to start? I know ... and I want to ...");
  return (
    <div className="relative min-h-screen flex flex-col bg-black overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern z-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Navbar />

      <main className="flex-grow flex flex-col items-center max-w-7xl mx-auto px-4 sm:px-6 pt-16 pb-8 w-full relative z-10">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[min(700px,100vw)] h-[420px] bg-amber-500/10 blur-[140px] rounded-full pointer-events-none -z-10" />

        <Reveal className="w-full max-w-6xl mb-12">
          <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">Courses</p>
          <h1 className="text-[28px] md:text-[40px] font-display font-bold tracking-tight text-white leading-[1.12] mb-5">Start where you are.</h1>
          <p className="text-lg md:text-xl text-stone-400 max-w-2xl">Recorded courses you can learn at your own pace, with live doubt sessions, and live cohorts from time to time. Each one starts from the basics and tells you what you will be able to do.</p>
        </Reveal>

        <div className="w-full max-w-6xl"><Banners placement="courses" /></div>

        <CoursesShowcase courses={catalog.filter((course) => !isQaFixture(course.slug) && course.listed !== false).map(toGridCourse)} whatsappNumber={support.whatsappNumber} />

        <Reveal className="w-full max-w-6xl mt-24">
          <section aria-labelledby="free-labs" className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-amber-500/[0.04] to-transparent p-8 md:p-12 grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-10 items-center">
            <div>
              <p className="font-mono text-xs text-amber-400 tracking-[0.2em] uppercase mb-4">Free practice</p>
              <h3 id="free-labs" className="font-display text-2xl md:text-[32px] font-bold text-white mb-4 [text-wrap:balance]">Not sure you can do this? Try one.</h3>
              <p className="text-lg text-stone-300 mb-8 max-w-lg">Python, Git and Linux practice that runs in your browser. Nothing to install, nothing to pay.</p>
              <Link href="/labs" className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-7 py-3.5 font-black text-black hover:bg-amber-400 transition-colors">Try a free lab <ArrowRight size={18} aria-hidden /></Link>
            </div>
            <div aria-hidden className="rounded-2xl border border-white/10 bg-[#0d1117] font-mono text-[13px] overflow-hidden min-w-0">
              <div className="h-9 bg-[#161b22] border-b border-white/5 flex items-center px-4 gap-2"><span className="w-2.5 h-2.5 rounded-full bg-red-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-green-500/70" /></div>
              <div className="p-5 leading-6 text-stone-300">
                <div><span className="text-blue-400">print</span>(<span className="text-emerald-300">&quot;I can do this&quot;</span>)</div>
                <div className="mt-3 text-stone-500">$ run</div>
                <div className="text-white">I can do this<span className="inline-block w-2 h-4 bg-amber-400 align-middle ml-1 motion-safe:animate-pulse" /></div>
                <div className="mt-3 text-emerald-400">✓ Your first program works</div>
              </div>
            </div>
          </section>
        </Reveal>

        {ask && (
          <Reveal className="w-full max-w-6xl mt-6">
            <section aria-labelledby="help-choosing" className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h3 id="help-choosing" className="text-xl font-bold text-white mb-2">Don&apos;t know which one to pick?</h3>
                <p className="text-stone-400 max-w-2xl">Tell me what you know today and what you want to do. I&apos;ll tell you where to start, even if it isn&apos;t one of my courses.</p>
              </div>
              <a href={ask} target="_blank" rel="noopener noreferrer" className="shrink-0 inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-6 py-3.5 font-bold text-white hover:bg-white/5 transition-colors"><MessageCircle size={18} aria-hidden /> Ask me on WhatsApp</a>
            </section>
          </Reveal>
        )}
      </main>
      <Footer />
    </div>
  );
}
