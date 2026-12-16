'use client';
import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { Music, Shield, Terminal } from 'lucide-react';
import { aboutCopy } from '@/data/pagesCopy';
import Reveal from '@/components/home/Reveal';

const ICONS = [Shield, Music, Terminal];

// The three chapters on a timeline whose line fills as the visitor scrolls (SCP-162). With reduced motion the line is simply full.
export default function Chapters() {
  const ref = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 60%'] });
  const fill = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  return (
    <ol ref={ref} className="relative flex flex-col gap-12">
      <span aria-hidden className="absolute left-6 top-6 bottom-6 w-px bg-white/10" />
      <motion.span aria-hidden className="absolute left-6 top-6 bottom-6 w-px bg-amber-500 origin-top" style={{ scaleY: reduce ? 1 : fill }} />
      {aboutCopy.chapters.map((c, i) => {
        const Icon = ICONS[i] ?? Terminal;
        return (
          <li key={c.title} className="relative pl-20">
            <span aria-hidden className="absolute left-0 top-1 w-12 h-12 rounded-full bg-black border-2 border-amber-500 flex items-center justify-center text-amber-400"><Icon size={20} /></span>
            <Reveal delay={0.05} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
              <p className="font-mono text-xs text-amber-500 uppercase tracking-[0.2em] mb-2">{c.tag}</p>
              <h3 className="font-display text-2xl md:text-3xl font-bold text-white mb-3">{c.title}</h3>
              <p className="text-stone-400 leading-relaxed">{c.text}</p>
              <p className="mt-5 pt-5 border-t border-white/10 text-stone-200"><span className="block font-mono text-[11px] text-stone-500 uppercase tracking-[0.2em] mb-1.5">What it means for you</span>{c.forYou}</p>
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
