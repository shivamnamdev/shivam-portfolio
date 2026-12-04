'use client';
import { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';

// The play button on the hero photo and its video dialog. Rendered only when data/homePage.ts has a usable YouTube link (lib/homeVideo.ts).
export default function HeroVideo({ embedUrl, label }: { embedUrl: string; label: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group inline-flex items-center gap-3 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/20 pl-2 pr-5 py-2 text-white font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
        <span className="w-10 h-10 rounded-full bg-amber-500 text-black flex items-center justify-center group-hover:scale-105 transition-transform"><Play size={18} fill="currentColor" /></span>
        {label}
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black" onClick={(e) => e.stopPropagation()}>
            <iframe src={embedUrl} title={label} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen className="w-full h-full" />
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close video" className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"><X size={22} /></button>
        </div>
      )}
    </>
  );
}
