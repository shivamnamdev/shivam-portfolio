'use client';
import { useEffect, useRef } from 'react';

// The numbered circles above the four step cards, joined by a line; a dot travels along it while the steps are on screen (SCP-170).
// Decoration only (aria-hidden): the cards below carry the numbers for screen readers and for small screens, where this row is hidden.
export default function StepsPath({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { el.dataset.go = e[0].isIntersecting ? 'true' : 'false'; }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden data-testid="steps-path" data-go="false" className="steps-path hidden lg:grid" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
      {Array.from({ length: count }, (_, i) => <span key={i} className="steps-node">{i + 1}</span>)}
      <span className="steps-travel" />
    </div>
  );
}
