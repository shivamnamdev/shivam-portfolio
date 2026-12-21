'use client';
import { Fragment } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

// A row of numbered step tiles joined by a line with a travelling dot (SCP-162): a course's modules or a path's stages.
// A column on phones and tablets, a row on large screens. The tiles rise in one after another when scrolled into view.
export default function FlowTiles({ steps, more = 0, planned = false }: { steps: string[]; more?: number; planned?: boolean }) {
  const reduce = useReducedMotion();
  if (steps.length === 0) return null;
  return (
    <ol className="flex flex-col lg:flex-row lg:items-stretch">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        return (
          <Fragment key={`${i}-${step}`}>
            <motion.li
              className="flex lg:flex-1 min-w-0"
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={reduce ? { duration: 0 } : { duration: 0.45, delay: i * 0.09, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={`w-full min-w-0 rounded-2xl border border-l-[3px] bg-white/[0.03] px-3 py-4 flex lg:flex-col items-center lg:text-center gap-3 transition-transform duration-300 hover:-translate-y-1 ${planned ? 'border-white/10 border-l-stone-600' : last ? 'border-amber-500/30 border-l-amber-500 shadow-[0_0_24px_rgba(245,200,15,0.12)]' : 'border-white/10 border-l-amber-500/70'}`}>
                <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold border ${planned ? 'bg-white/5 border-white/10 text-stone-400' : 'bg-amber-500/10 border-amber-500/25 text-amber-400'}`}>{String(i + 1).padStart(2, '0')}</span>
                <span className="text-sm font-semibold text-stone-100 leading-snug min-w-0 break-words">{step}</span>
              </div>
            </motion.li>
            {!last && (
              <li aria-hidden className="relative shrink-0 self-center h-6 w-px lg:h-px lg:w-5 xl:w-7 bg-amber-500/25">
                {!planned && <span className="flow-dot" style={{ animationDelay: `${i * 0.5}s` }} />}
              </li>
            )}
          </Fragment>
        );
      })}
      {more > 0 && <li className="self-center mt-3 lg:mt-0 lg:ml-3 shrink-0 font-mono text-xs text-stone-500">+{more} more</li>}
    </ol>
  );
}
