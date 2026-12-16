import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Reveal, { SectionHeading } from "@/components/home/Reveal";
import Chapters from "@/components/about/Chapters";
import { aboutCopy } from "@/data/pagesCopy";

// SCP-162: who teaches here and why the platform exists. Copy lives in data/pagesCopy.ts.
export default function AboutPage() {
  return (
    <div className="relative min-h-screen flex flex-col bg-black overflow-x-clip">
      <div className="absolute inset-x-0 top-0 h-[900px] bg-grid-pattern z-0 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Navbar />

      <main className="flex-grow flex flex-col max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8 w-full relative z-10">
        <section className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-10 lg:gap-16 items-center">
          <Reveal>
            <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-5">About</p>
            <h1 className="font-display font-bold tracking-tight text-white text-4xl sm:text-5xl lg:text-6xl leading-[1.04] mb-7 [text-wrap:balance]">
              {aboutCopy.headlineLead} <span className="text-amber-400">{aboutCopy.headlineHighlight}</span>
            </h1>
            <p className="text-lg md:text-xl text-stone-300 leading-relaxed max-w-xl">{aboutCopy.intro}</p>
          </Reveal>
          <Reveal delay={0.12}>
            <div className="relative aspect-[4/5] max-w-sm mx-auto rounded-3xl overflow-hidden border border-white/10 bg-[#0b0b0b]">
              {/* eslint-disable-next-line @next/next/no-img-element -- static asset, sized by CSS */}
              <img src="/shivam.png" alt="Shivam Namdev" className="absolute inset-0 w-full h-full object-cover object-[50%_20%] scale-[1.35] origin-[50%_30%]" />
              <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
              <p className="absolute left-6 bottom-6 font-display text-2xl font-bold text-white">Shivam Namdev</p>
            </div>
          </Reveal>
        </section>

        <section className="pt-28 max-w-3xl" aria-labelledby="why">
          <SectionHeading eyebrow="A note from me" id="why" title={aboutCopy.letterTitle} />
          <div className="flex flex-col gap-6 text-lg text-stone-300 leading-relaxed">
            {aboutCopy.letter.map((p, i) => <Reveal key={i}><p>{p}</p></Reveal>)}
          </div>
          <Reveal><blockquote className="mt-10 border-l-4 border-amber-500 pl-6 font-display text-2xl md:text-3xl text-white leading-snug [text-wrap:balance]">{aboutCopy.letterQuote}</blockquote></Reveal>
        </section>

        <section className="pt-28" aria-labelledby="chapters">
          <SectionHeading eyebrow="How I got here" id="chapters" title="Three times from zero." />
          <Chapters />
        </section>

        <section className="pt-28" aria-labelledby="promises">
          <SectionHeading eyebrow="Before you trust me with your time" id="promises" title="What I promise you" />
          <ul className="border-t border-white/10">
            {aboutCopy.promises.map((p, i) => (
              <li key={p.text}>
                <Reveal delay={i * 0.06} className="flex items-center gap-4 py-6 border-b border-white/10">
                  <span aria-hidden className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${p.kept ? "bg-emerald-500/15 text-emerald-400" : "bg-white/5 text-stone-500"}`}>{p.kept ? <Check size={19} /> : <X size={19} />}</span>
                  <span className={`text-xl md:text-2xl font-semibold ${p.kept ? "text-white" : "text-stone-400"}`}>{p.text}</span>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>

        <Reveal className="mt-28">
          <section aria-labelledby="next-step" className="relative overflow-hidden rounded-[2rem] border border-amber-500/30 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.25),transparent_65%)] px-6 py-16 md:py-20 text-center flex flex-col items-center">
            <h2 id="next-step" className="font-display text-3xl md:text-5xl font-bold text-white mb-9 [text-wrap:balance]">Come and see how I teach.</h2>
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
