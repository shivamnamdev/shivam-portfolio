'use client';
import { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { CTA_ENROLL } from '@/components/ctaStyles';
import { homeCta } from '@/data/homePage';
import type { NextCohort } from '@/lib/homeCohorts';
import { TYPE_FROM, TYPE_TO } from '@/lib/typingSound';
import TypingSound from './TypingSound';

// The page opens on this card (SCP-163): it stays pinned while the visitor scrolls, the headline lights up word by word, the line and
// the button pop in, then it releases and the hero follows. "Reduce motion" is handled in CSS (no pin, everything at full strength),
// so the server and the browser render the same markup.
const HEADLINE = "You don't need to be good to start. You get good by starting.";
const WORDS = HEADLINE.split(' ');
const still = 'motion-reduce:!opacity-100 motion-reduce:!transform-none';

function Word({ word, index, progress }: { word: string; index: number; progress: MotionValue<number> }) {
  const from = TYPE_FROM + (index / WORDS.length) * (TYPE_TO - TYPE_FROM - 0.08);
  const opacity = useTransform(progress, [from, from + 0.08], [0.14, 1]);
  return <motion.span style={{ opacity }} className={still}>{word}{index < WORDS.length - 1 ? ' ' : ''}</motion.span>;
}

export default function HomeIntro({ next }: { next: NextCohort | null }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });

  const cardScale = useTransform(progress, [0, 0.55, 0.88, 1], [0.9, 1, 1, 0.94]);
  const cardOpacity = useTransform(progress, [0.88, 1], [1, 0.35]);
  const glow = useTransform(progress, [0, 0.6], [0.3, 1]);
  const photoScale = useTransform(progress, [0, 0.25], [1.35, 1]);
  const lineOpacity = useTransform(progress, [0.48, 0.6], [0, 1]);
  const lineY = useTransform(progress, [0.48, 0.6], [24, 0]);
  const ctaOpacity = useTransform(progress, [0.56, 0.68], [0.2, 1]);
  const ctaScale = useTransform(progress, [0.56, 0.68], [0.85, 1]);
  const hintOpacity = useTransform(progress, [0, 0.08], [1, 0]);

  return (
    <section ref={ref} id="intro" aria-labelledby="intro-heading" className="relative w-full h-[240svh] -mt-[90px] md:-mt-[110px] motion-reduce:h-auto motion-reduce:mt-16 motion-reduce:mb-16">
      <div className="sticky top-0 h-svh flex items-center justify-center motion-reduce:static motion-reduce:h-auto">
        <motion.div style={{ scale: cardScale, opacity: cardOpacity }} className={`relative w-full overflow-hidden rounded-[2rem] border border-amber-500/30 bg-surface/90 px-6 py-16 md:py-24 text-center flex flex-col items-center ${still}`}>
          <motion.div aria-hidden style={{ opacity: glow }} className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,200,15,0.25),transparent_65%)] pointer-events-none ${still}`} />
          {/* eslint-disable-next-line @next/next/no-img-element -- static asset, sized by CSS */}
          <motion.img src="/shivam.png" alt="" aria-hidden style={{ scale: photoScale }} className={`relative w-20 h-20 rounded-full object-cover object-[50%_22%] border-2 border-amber-500 mb-8 ${still}`} />
          <h2 id="intro-heading" className="relative font-display text-[28px] md:text-[40px] font-bold tracking-tight text-white mb-5 max-w-3xl leading-[1.12] [text-wrap:balance]">
            {WORDS.map((w, i) => <Word key={i} word={w} index={i} progress={progress} />)}
          </h2>
          <motion.p style={{ opacity: lineOpacity, y: lineY }} className={`relative text-lg text-stone-300 mb-10 max-w-xl ${still}`}>
            {next ? `${next.title} is open${next.statusText ? ` · ${next.statusText}` : ''}.` : 'New courses open soon. See what is coming, or ask to hear first.'}
          </motion.p>
          <motion.div style={{ opacity: ctaOpacity, scale: ctaScale }} className={`relative ${still}`}>
            <a href="#courses" className={`inline-flex items-center gap-2 px-9 py-4 rounded-full text-lg font-black ${CTA_ENROLL}`}>
              {homeCta} <ArrowRight size={20} />
            </a>
          </motion.div>
        </motion.div>
        <motion.div aria-hidden style={{ opacity: hintOpacity }} className="absolute bottom-6 inset-x-0 flex flex-col items-center gap-1 text-stone-500 text-xs font-mono tracking-[0.2em] uppercase pointer-events-none motion-reduce:hidden">
          Scroll
          <ChevronDown size={18} className="animate-bounce" />
        </motion.div>
        <TypingSound progress={progress} total={HEADLINE.length} />
      </div>
    </section>
  );
}
