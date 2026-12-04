import { homeInstructor } from '@/data/homePage';
import Reveal from './Reveal';

// Section 06: the instructor, in the same visual language as the rest of the page (the long InstructorStory stays on the course pages).
export default function HomeInstructor() {
  return (
    <section className="w-full pt-32" aria-labelledby="instructor">
      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-20 items-start">
        <Reveal className="relative lg:sticky lg:top-28">
          <div className="relative aspect-[4/5] rounded-3xl overflow-hidden border border-white/10 bg-[#0b0b0b]">
            {/* eslint-disable-next-line @next/next/no-img-element -- static asset, sized by CSS */}
            <img src="/shivam.png" alt="Shivam Namdev" className="absolute inset-0 w-full h-full object-cover object-[50%_20%] scale-[1.35] origin-[50%_30%]" />
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
            <p className="absolute left-6 bottom-6 font-display text-2xl font-bold text-white">Shivam Namdev</p>
          </div>
        </Reveal>
        <div>
          <Reveal>
            <p className="font-mono text-xs text-amber-500 tracking-[0.2em] uppercase mb-4">Your instructor</p>
            <h2 id="instructor" className="text-4xl md:text-5xl font-display font-bold tracking-tight text-white leading-[1.05] mb-6 [text-wrap:balance]">{homeInstructor.headline}</h2>
            <p className="text-lg text-stone-300 leading-relaxed mb-12 max-w-xl">{homeInstructor.intro}</p>
          </Reveal>
          <ol className="relative border-l border-white/15 ml-2 flex flex-col gap-10 mb-12">
            {homeInstructor.chapters.map((c, i) => (
              <li key={c.title} className="pl-8 relative">
                <span aria-hidden className={`absolute -left-[7px] top-1.5 w-3.5 h-3.5 rounded-full ${i === homeInstructor.chapters.length - 1 ? 'bg-amber-500' : 'bg-stone-600'}`} />
                <Reveal delay={i * 0.08}>
                  <p className="font-mono text-xs text-stone-500 uppercase tracking-[0.2em] mb-1">{c.tag}</p>
                  <h3 className="text-2xl font-bold text-white mb-2">{c.title}</h3>
                  <p className="text-stone-400 leading-relaxed max-w-lg">{c.text}</p>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal>
            <blockquote className="border-l-4 border-amber-500 pl-6 font-display text-2xl text-white leading-snug max-w-xl">&ldquo;{homeInstructor.quote}&rdquo;</blockquote>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
