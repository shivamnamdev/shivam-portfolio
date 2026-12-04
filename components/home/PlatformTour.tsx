import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import Reveal, { SectionHeading } from './Reveal';

// Section 08: what learners use on every path, drawn as small product views (illustrations of the real lab, Git practice and certificate).
// Real screenshots can replace the three panels once chosen.
function LabPanel() {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0d1117] overflow-hidden font-mono text-[13px]">
      <div className="h-9 bg-[#161b22] border-b border-white/5 flex items-center px-4 gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-amber-500/70" /><span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
        <span className="ml-2 text-stone-500 text-xs">lab_04_lists.py</span>
        <span className="ml-auto rounded-md bg-emerald-500 text-black text-[11px] font-bold px-2.5 py-0.5 font-sans">▶ Run</span>
      </div>
      <pre className="p-5 leading-6 text-stone-300 overflow-x-auto"><code>
<span className="text-stone-600">1 </span>marks = [<span className="text-amber-400">72</span>, <span className="text-amber-400">88</span>, <span className="text-amber-400">95</span>]{'\n'}
<span className="text-stone-600">2 </span><span className="text-purple-400">def</span> <span className="text-blue-400">average</span>(nums):{'\n'}
<span className="text-stone-600">3 </span>    <span className="text-purple-400">return</span> <span className="text-blue-400">sum</span>(nums) / <span className="text-blue-400">len</span>(nums){'\n'}
<span className="text-stone-600">4 </span><span className="text-blue-400">print</span>(<span className="text-blue-400">round</span>(average(marks), <span className="text-amber-400">1</span>))
</code></pre>
      <div className="border-t border-white/5 px-5 py-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
        <span className="text-stone-500">output</span><span className="text-white">85.0</span>
        <span className="text-stone-500">checks</span><span className="text-emerald-400">✓ returns a float · ✓ handles 3 marks · ✓ rounds to 1 place</span>
      </div>
    </div>
  );
}

function GitPanel() {
  // main: 3 commits; feature branch: 2 commits merged back.
  return (
    <svg viewBox="0 0 320 150" className="w-full h-auto" role="img" aria-label="A Git graph with a feature branch merged into main">
      <path d="M20 100 H300" stroke="#f59e0b" strokeWidth="3" fill="none" />
      <path d="M90 100 C 110 100, 110 45, 135 45 H215 C 240 45, 240 100, 260 100" stroke="#60a5fa" strokeWidth="3" fill="none" />
      {[20, 90, 260, 300].map((x) => <circle key={x} cx={x} cy={100} r="8" fill="#0d1117" stroke="#f59e0b" strokeWidth="3" />)}
      {[150, 200].map((x) => <circle key={x} cx={x} cy={45} r="8" fill="#0d1117" stroke="#60a5fa" strokeWidth="3" />)}
      <text x="20" y="132" fill="#a8a29e" fontSize="12" fontFamily="monospace">main</text>
      <text x="140" y="22" fill="#93c5fd" fontSize="12" fontFamily="monospace">feature/login</text>
      <text x="236" y="132" fill="#fcd34d" fontSize="12" fontFamily="monospace">merge</text>
    </svg>
  );
}

function CertificatePanel() {
  return (
    <div className="aspect-[1.4] rounded-lg border-2 border-amber-500 p-1">
      <div className="h-full border border-amber-400/60 flex flex-col items-center justify-center text-center px-4">
        <p className="text-[10px] tracking-[0.25em] text-stone-400">CERTIFICATE OF COMPLETION</p>
        <p className="font-display text-xl font-bold text-amber-400 my-2">YOUR NAME</p>
        <p className="text-[11px] text-stone-400">Your course</p>
        <p className="mt-4 text-[10px] text-stone-500 border-t border-stone-600 pt-1">Shivam Namdev · Lead Instructor</p>
      </div>
    </div>
  );
}

export default function PlatformTour() {
  const cell = 'rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:p-8 flex flex-col gap-6';
  return (
    <section className="w-full pt-32" aria-labelledby="platform">
      <SectionHeading eyebrow="Inside the platform" id="platform" title="Built for doing, not watching." />
      <Reveal className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:p-10 grid grid-cols-1 lg:grid-cols-[0.8fr_1.4fr] gap-8 lg:gap-12 items-center mb-6">
        <div>
          <h3 className="font-display text-3xl md:text-4xl font-bold text-white mb-4 [text-wrap:balance]">Labs that run in your browser</h3>
          <p className="text-lg text-stone-400">Write the code, press Run, and see each check pass or fail right away. Nothing to install, on any laptop. Shown here with Python.</p>
        </div>
        <div className="min-w-0"><LabPanel /></div>
      </Reveal>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        <Reveal delay={0.08} className={cell}>
          <div>
            <h3 className="text-xl font-bold text-white mb-2">Tools you can try safely</h3>
            <p className="text-stone-400">Practise Git in a simulator: commit, branch and merge before touching a real project.</p>
          </div>
          <div className="rounded-2xl bg-[#0d1117] border border-white/5 p-4"><GitPanel /></div>
        </Reveal>
        <Reveal delay={0.16} className={cell}>
          <div>
            <h3 className="text-xl font-bold text-white mb-2">Replay lessons, earn a certificate</h3>
            <p className="text-stone-400">Rewatch every lesson as often as you need, then earn your certificate when you complete the course.</p>
          </div>
          <div className="rounded-2xl bg-[#0d1117] border border-white/5 p-4 flex justify-center"><div className="w-full max-w-[300px]"><CertificatePanel /></div></div>
        </Reveal>
      </div>
      <Link href="/courses" className="inline-flex items-center gap-2 text-white font-bold group">
        See what each course includes <ArrowUpRight size={18} className="text-amber-500 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
      </Link>
    </section>
  );
}
