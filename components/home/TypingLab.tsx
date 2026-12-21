'use client';
import { useEffect, useRef, useState } from 'react';
import { tokenize, typedPrefix } from '@/lib/codeHighlight';

// The lab card on the home page types its own code, presses Run and shows the result, then starts again (SCP-170). The finished code and result are what the
// server renders and what visitors with "reduce motion" keep seeing; the typing starts only in the browser. It pauses while it is off screen.
const CODE = 'name = "Aisha"\nprint("Hello,", name)';
const KIND_CLASS = { plain: '', name: 'text-sky-300', string: 'text-emerald-300' } as const;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function TypingLab() {
  const [count, setCount] = useState(CODE.length);
  const [showResult, setShowResult] = useState(true);
  const [pressed, setPressed] = useState(false);
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let alive = true;
    let visible = true;
    const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0.2 });
    if (box.current) io.observe(box.current);
    (async () => {
      // `alive` is checked after every wait: when React restarts the effect (or the page is left) the old loop must stop, not finish its round.
      while (alive) {
        setShowResult(false); setTyping(true);
        for (let i = 0; i <= CODE.length; i++) {
          setCount(i);
          await wait(CODE[i - 1] === '\n' ? 260 : 55);
          if (!alive) return;
          while (!visible) { await wait(400); if (!alive) return; }
        }
        setTyping(false);
        await wait(500); if (!alive) return;
        setPressed(true); await wait(180); if (!alive) return;
        setPressed(false);
        setShowResult(true);
        await wait(3800);
      }
    })();
    return () => { alive = false; io.disconnect(); };
  }, []);

  const lines = tokenize(typedPrefix(CODE, count));
  return (
    <div ref={box} className="rounded-2xl border border-white/10 bg-surface-well overflow-hidden font-mono text-[13px] shadow-[0_0_0_1px_rgba(245,200,15,0.2),0_18px_60px_rgba(245,200,15,0.07)]">
      <div className="h-9 bg-surface-deep border-b border-white/5 flex items-center px-4 gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-white/15" /><span className="w-2.5 h-2.5 rounded-full bg-white/15" /><span className="w-2.5 h-2.5 rounded-full bg-white/15" />
        <span className="ml-2 text-stone-500 text-xs">your_first_program.py</span>
        <span className={`ml-auto rounded-md bg-amber-500 text-black text-[11px] font-bold px-2.5 py-0.5 font-sans transition ${pressed ? 'brightness-125 scale-95' : ''}`}>▶ Run</span>
      </div>
      <pre className="p-5 leading-6 text-stone-300 overflow-x-auto min-h-[76px]" aria-label={CODE}>
        <code>
          {lines.map((tokens, li) => (
            <span key={li}>
              {li > 0 ? '\n' : ''}
              {tokens.map((t, ti) => <span key={ti} className={KIND_CLASS[t.kind]}>{t.text}</span>)}
            </span>
          ))}
          {typing && <span aria-hidden className="inline-block w-[7px] h-[14px] align-[-2px] ml-px bg-amber-500 animate-pulse" />}
        </code>
      </pre>
      <div className={`border-t border-white/5 px-5 py-4 leading-6 min-h-[74px] ${showResult ? '' : 'invisible'}`}><p className="text-white">Hello, Aisha</p><p className="text-emerald-400">✓ All tests passed</p></div>
    </div>
  );
}
