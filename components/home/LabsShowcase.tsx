import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Reveal, { SectionHeading } from './Reveal';

// Proof that the courses are hands-on: a small illustration of the real browser lab, and the way in.
function LabPanel() {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0d1117] overflow-hidden font-mono text-[13px]">
      <div className="h-9 bg-[#161b22] border-b border-white/5 flex items-center px-4 gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
        <span className="ml-2 text-stone-500 text-xs">your_first_program.py</span>
        <span className="ml-auto rounded-md bg-emerald-500 text-black text-[11px] font-bold px-2.5 py-0.5 font-sans">▶ Run</span>
      </div>
      <pre className="p-5 leading-6 text-stone-300 overflow-x-auto"><code>{'name = "Aisha"\nprint("Hello,", name)'}</code></pre>
      <div className="border-t border-white/5 px-5 py-4 leading-6"><p className="text-white">Hello, Aisha</p><p className="text-emerald-400">✓ All tests passed</p></div>
    </div>
  );
}

export default function LabsShowcase() {
  return (
    <section className="w-full pt-24" aria-labelledby="home-labs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
        <div>
          <SectionHeading eyebrow="Practice" id="home-labs" title="You practise on day one">
            Every course comes with labs that run in your browser. Write the code, press Run, and see if it works. Nothing to install.
          </SectionHeading>
          <Link href="/labs" className="inline-flex items-center gap-2 text-white font-bold group">
            Open the labs <ArrowUpRight size={18} className="text-amber-500 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" aria-hidden />
          </Link>
        </div>
        <Reveal delay={0.08} className="min-w-0"><LabPanel /></Reveal>
      </div>
    </section>
  );
}
