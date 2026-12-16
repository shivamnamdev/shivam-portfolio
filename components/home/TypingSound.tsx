'use client';
import { useEffect, useRef, useState } from 'react';
import { useMotionValueEvent, type MotionValue } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { keystrokeDue, typedChars } from '@/lib/typingSound';

// One mechanical-sounding key press: a few milliseconds of filtered noise, slightly different each time. Generated, so there is no audio file.
function keystroke(ctx: AudioContext) {
  const length = Math.floor(ctx.sampleRate * 0.035);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 6);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800 + Math.random() * 1400;
  filter.Q.value = 0.9;
  const gain = ctx.createGain();
  gain.gain.value = 0.22 + Math.random() * 0.12;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

// Off until the visitor presses it: browsers block audio before a click, and scrolling does not count as one.
export default function TypingSound({ progress, total }: { progress: MotionValue<number>; total: number }) {
  const [on, setOn] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const chars = useRef(0);
  const lastAt = useRef(0);

  useEffect(() => () => { void ctx.current?.close(); }, []);

  useMotionValueEvent(progress, 'change', (p) => {
    const next = typedChars(p, total);
    const now = performance.now();
    if (on && ctx.current && keystrokeDue(chars.current, next, now, lastAt.current)) {
      keystroke(ctx.current);
      lastAt.current = now;
    }
    chars.current = next;
  });

  const toggle = () => {
    if (!on) {
      ctx.current ??= new AudioContext();
      void ctx.current.resume();
      keystroke(ctx.current); // confirms straight away that sound works
    }
    setOn(!on);
  };

  const Icon = on ? Volume2 : VolumeX;
  return (
    <button type="button" onClick={toggle} aria-pressed={on} aria-label="Typing sound" className="absolute bottom-5 left-0 z-10 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/60 backdrop-blur px-3.5 py-2 text-xs font-medium text-stone-300 hover:text-white hover:border-amber-500/50 transition-colors motion-reduce:hidden">
      <Icon size={16} className={on ? 'text-amber-400' : ''} />
      {on ? 'Sound on' : 'Sound off'}
    </button>
  );
}
