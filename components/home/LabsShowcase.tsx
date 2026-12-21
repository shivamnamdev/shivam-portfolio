import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Reveal, { SectionHeading } from './Reveal';
import TypingLab from './TypingLab';

// Proof that the courses are hands-on: the real kind of lab, typing its own code (TypingLab), and the way in.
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
        <Reveal delay={0.08} className="min-w-0"><TypingLab /></Reveal>
      </div>
    </section>
  );
}
