import Link from 'next/link';
import { ArrowUpRight, Award, Code2, GitBranch } from 'lucide-react';
import { homePlatform } from '@/data/homePage';

const ICONS = { code: Code2, git: GitBranch, award: Award } as const;

// Section 07: what learners use inside the portal. Screenshots replace the icons once the owner picks them.
export default function PlatformTour() {
  return (
    <section className="w-full py-20" aria-labelledby="platform">
      <p className="font-mono text-xs text-amber-500 tracking-widest mb-3">INSIDE THE PLATFORM</p>
      <h2 id="platform" className="text-3xl md:text-5xl font-display font-black text-white mb-12 max-w-3xl [text-wrap:balance]">Built for practice, not just watching.</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        {homePlatform.map((p) => {
          const Icon = ICONS[p.icon];
          return (
            <div key={p.title} className="rounded-2xl border border-white/10 bg-[#121212] p-8 flex flex-col gap-4">
              <span className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center"><Icon size={24} className="text-amber-500" /></span>
              <h3 className="text-xl font-bold text-white">{p.title}</h3>
              <p className="text-stone-400 leading-relaxed">{p.text}</p>
            </div>
          );
        })}
      </div>
      <Link href="/courses" className="inline-flex items-center gap-2 text-white font-bold group">
        See what each course includes <ArrowUpRight size={18} className="text-amber-500 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
      </Link>
    </section>
  );
}
