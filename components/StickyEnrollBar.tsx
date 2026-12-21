'use client';
import { useEffect, useState } from 'react';
import { CTA_ENROLL } from './ctaStyles';

// Mobile-only bottom bar that keeps the enroll action one tap away. Hidden while the hero
// (and, on the home page, the intro above it) or the enrollment section itself is on screen, so it never duplicates a visible CTA.
export default function StickyEnrollBar({ targetId, priceLabel, ctaLabel = 'Enroll Now' }: { targetId: string; priceLabel?: string; ctaLabel?: string }) {
  const [heroVisible, setHeroVisible] = useState(true);
  const [introVisible, setIntroVisible] = useState(false);
  const [targetVisible, setTargetVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById('hero');
    const intro = document.getElementById('intro');
    const target = document.getElementById(targetId);
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === hero) setHeroVisible(entry.isIntersecting);
        if (entry.target === intro) setIntroVisible(entry.isIntersecting);
        if (entry.target === target) setTargetVisible(entry.isIntersecting);
      }
    });
    if (hero) observer.observe(hero);
    else setHeroVisible(false); // a page without a hero: only the intro and the target hide the bar
    if (intro) observer.observe(intro);
    if (target) observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (heroVisible || introVisible || targetVisible) return null;

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0b0d12]/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-3">
      {priceLabel && <p className="text-sm text-stone-300"><span className="block text-[10px] uppercase tracking-widest text-stone-500 font-bold">Starting at</span><span className="font-black text-white text-lg">{priceLabel}</span></p>}
      <button onClick={() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' })} className={`flex-1 max-w-[60%] py-3 rounded-full font-black ${CTA_ENROLL}`}>
        {ctaLabel}
      </button>
    </div>
  );
}
