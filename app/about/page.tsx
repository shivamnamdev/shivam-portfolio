import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Reveal, { SectionHeading } from "@/components/home/Reveal";
import InstructorStory from "@/components/InstructorStory";
import { aboutCopy } from "@/data/pagesCopy";

// SCP-162, SCP-167: who teaches here, in the owner's own words. Copy lives in data/pagesCopy.ts.
export default function AboutPage() {
  return (
    <div className="relative min-h-screen flex flex-col bg-black overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern z-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Navbar />

      <main className="flex-grow flex flex-col max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8 w-full relative z-10">
        <InstructorStory />

        <section className="pt-8" aria-labelledby="promises">
          <SectionHeading eyebrow="Before you trust me with your time" id="promises" title="What I promise you" />
          <ul className="border-t border-white/10">
            {aboutCopy.promises.map((p, i) => (
              <li key={p.text}>
                <Reveal delay={i * 0.06} className="flex items-center gap-4 py-5 border-b border-white/10">
                  <span aria-hidden className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${p.kept ? "bg-emerald-500/15 text-emerald-400" : "bg-white/5 text-stone-500"}`}>{p.kept ? <Check size={19} /> : <X size={19} />}</span>
                  <span className={`text-base md:text-lg font-semibold ${p.kept ? "text-white" : "text-stone-400"}`}>{p.text}</span>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        <Reveal className="mt-24">
          <section aria-labelledby="next-step" className="relative overflow-hidden rounded-[2rem] border border-amber-500/30 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.25),transparent_65%)] px-6 py-16 md:py-20 text-center flex flex-col items-center">
            <h2 id="next-step" className="font-display text-2xl md:text-[32px] font-bold text-white mb-9 [text-wrap:balance]">Come and see how I teach.</h2>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href="/courses" className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-8 py-4 font-black text-black hover:bg-amber-400 transition-colors">Browse courses <ArrowRight size={19} aria-hidden /></Link>
              <Link href="/labs" className="inline-flex items-center rounded-full border border-white/15 px-7 py-4 font-bold text-white hover:bg-white/5 transition-colors">Try a free lab</Link>
            </div>
          </section>
        </Reveal>
      </main>
      <Footer />
    </div>
  );
}
