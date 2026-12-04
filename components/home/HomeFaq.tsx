import Link from 'next/link';
import { Plus } from 'lucide-react';
import { homeFaq } from '@/data/homePage';
import Reveal from './Reveal';

// Section 08: questions people ask before paying. Native <details>, so it works without JavaScript and with the keyboard.
export default function HomeFaq({ whatsappNumber }: { whatsappNumber: string }) {
  return (
    <section className="w-full pt-32" aria-labelledby="faq">
      <div className="grid grid-cols-1 lg:grid-cols-[0.8fr_1.2fr] gap-12 lg:gap-20">
        <Reveal>
          <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">Before you enroll</p>
          <h2 id="faq" className="text-4xl md:text-5xl font-display font-bold tracking-tight text-white leading-[1.05] mb-6">Questions, answered.</h2>
          <p className="text-stone-400 text-lg">
            Still unsure?{' '}
            <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-4 decoration-amber-500 hover:text-amber-300">Message on WhatsApp</a>{' '}
            or read the <Link href="/refund" className="text-white underline underline-offset-4 decoration-stone-600 hover:text-amber-300">refund policy</Link>.
          </p>
        </Reveal>
        <Reveal delay={0.08} className="border-t border-white/10">
          {homeFaq.map((f) => (
            <details key={f.q} className="group border-b border-white/10">
              <summary className="flex items-center justify-between gap-6 py-6 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-lg md:text-xl font-semibold text-white hover:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400 rounded">
                {f.q}
                <Plus size={22} className="shrink-0 text-amber-500 transition-transform group-open:rotate-45" aria-hidden />
              </summary>
              <p className="pb-6 -mt-1 text-stone-400 leading-relaxed max-w-2xl">{f.a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
