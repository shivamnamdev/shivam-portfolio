'use client';
import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

// One shared entrance for the home page sections: a short rise and fade, once. Off for visitors who ask for reduced motion.
export default function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

// The heading every section shares: a mono eyebrow and a large display title.
export function SectionHeading({ eyebrow, title, id, center = false, children }: { eyebrow: string; title: ReactNode; id: string; center?: boolean; children?: ReactNode }) {
  return (
    <Reveal className={`mb-14 ${center ? 'text-center flex flex-col items-center' : ''}`}>
      <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">{eyebrow}</p>
      <h2 id={id} className="text-4xl md:text-6xl font-display font-bold tracking-tight text-white max-w-4xl leading-[1.02] [text-wrap:balance]">{title}</h2>
      {children && <div className="mt-5 text-lg text-stone-400 max-w-2xl">{children}</div>}
    </Reveal>
  );
}
