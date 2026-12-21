'use client';
import { useEffect, useRef } from 'react';

// The brighter dots near a mouse pointer (SCP-170). Touch screens and "reduce motion" get nothing: the layer is hidden in CSS and no listener is added.
export default function Spotlight() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const move = (e: MouseEvent) => {
      el.style.setProperty('--mx', `${e.clientX}px`);
      el.style.setProperty('--my', `${e.clientY}px`);
      el.dataset.on = 'true';
    };
    const leave = () => { el.dataset.on = 'false'; };
    document.addEventListener('mousemove', move, { passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    return () => { document.removeEventListener('mousemove', move); document.documentElement.removeEventListener('mouseleave', leave); };
  }, []);
  return <div ref={ref} aria-hidden className="site-spot" data-on="false" />;
}
