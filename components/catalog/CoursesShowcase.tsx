'use client';
import { useEffect, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { Bell, Calendar, ChevronRight, GraduationCap } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import FlowTiles from './FlowTiles';
import { cardPrice, INSTRUCTOR, type GridCourse } from '@/lib/catalogCard';
import { COURSES_TABS, catalogTabs, tabFromHash, type CoursesTab } from '@/lib/coursesPage';
import { whatsappLink } from '@/lib/homeLinks';
import { homePaths } from '@/data/homePage';
import { pathSteps } from '@/data/pagesCopy';
import type { CurrencyCode } from '@/lib/pricing';

const PANEL = 'rounded-3xl border border-white/10 bg-[#0a0a0d] bg-[radial-gradient(rgba(255,255,255,0.045)_1px,transparent_1px)] [background-size:22px_22px] p-5 sm:p-7 flex flex-col gap-6';

function CoursePanel({ course, currency, whatsappNumber }: { course: GridCourse; currency: CurrencyCode; whatsappNumber: string }) {
  const reduce = useReducedMotion();
  const price = cardPrice(course, currency);
  const steps = course.modules.length > 0 ? course.modules : course.highlights;
  const live = course.format !== 'recorded';
  const notify = course.enrollmentClosed
    ? whatsappLink(whatsappNumber, live ? `Hi Shivam, please tell me about the next batch of "${course.title}".` : `Hi Shivam, please tell me when "${course.title}" opens.`)
    : null;
  return (
    <motion.div className={PANEL} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={reduce ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-lg bg-sky-500/10 text-sky-300 px-3 py-1 font-mono text-[11px] font-bold tracking-wider">{live ? 'LIVE' : 'RECORDED'}</span>
        <h2 className="text-xl md:text-2xl font-bold text-white min-w-0">{course.title}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${course.enrollmentClosed ? 'bg-white/10 text-stone-400' : 'bg-emerald-500/15 text-emerald-300'}`}>{course.statusText}</span>
        <span className="ml-auto text-right">
          <span className={`block text-2xl font-black ${course.enrollmentClosed ? 'text-stone-500' : 'text-white'}`}>{price.label}</span>
          {price.note && <span className="block text-[11px] font-semibold text-stone-500">{price.note}</span>}
        </span>
      </div>
      <FlowTiles steps={steps} more={course.modules.length > 0 ? course.moreModules : 0} />
      <div className="flex flex-col md:flex-row md:items-center gap-4 border-t border-white/10 pt-5">
        <div className="flex flex-col gap-1.5 text-sm min-w-0 md:flex-1">
          <p className="flex items-center gap-2 text-stone-300 font-medium"><GraduationCap size={16} className="text-amber-500 shrink-0" aria-hidden /> Taught by {INSTRUCTOR}</p>
          <p className="flex items-center gap-2 text-stone-400 font-medium"><Calendar size={16} className="text-amber-500 shrink-0" aria-hidden /> <span>{course.duration}</span></p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          {notify && (
            <a href={notify} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 px-5 py-3 text-sm font-bold text-black hover:bg-emerald-400 transition-colors">
              <Bell size={16} aria-hidden /> {live ? 'Tell me about the next batch' : 'Tell me when it opens'}
            </a>
          )}
          <Link href={`/courses/${course.slug}`} className={`inline-flex items-center justify-center gap-1 rounded-full px-6 py-3 text-sm font-bold transition-colors ${course.enrollmentClosed ? 'border border-white/20 bg-white/5 text-white hover:bg-white/10' : 'bg-amber-500 text-black hover:bg-amber-400'}`}>
            View Details <ChevronRight size={17} aria-hidden />
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

function Paths({ whatsappNumber }: { whatsappNumber: string }) {
  const [active, setActive] = useState(homePaths[0].id);
  const path = homePaths.find((p) => p.id === active) ?? homePaths[0];
  const available = path.status === 'available';
  const notify = whatsappLink(whatsappNumber, `Hi Shivam, please tell me when the ${path.title} path opens.`);
  return (
    <div className={PANEL}>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Choose a learning path">
        {homePaths.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === active} onClick={() => setActive(p.id)}
            className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${p.id === active ? 'border-amber-500/50 bg-amber-500/10 text-white' : 'border-white/10 bg-white/[0.02] text-stone-400 hover:text-white'}`}>
            {p.title}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl md:text-2xl font-bold text-white">{path.title}</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${available ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-stone-400'}`}>{available ? 'Available' : 'Coming next'}</span>
      </div>
      <FlowTiles key={path.id} steps={pathSteps[path.id] ?? []} planned={!available} />
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-white/10 pt-5">
        <p className="text-sm text-stone-400 sm:flex-1">{path.topics}.{available ? '' : ' These are the planned topics and may change before it opens.'}</p>
        {available ? (
          <a href="#courses" className="inline-flex items-center justify-center gap-1 rounded-full bg-amber-500 px-6 py-3 text-sm font-bold text-black hover:bg-amber-400 transition-colors">See the courses <ChevronRight size={17} aria-hidden /></a>
        ) : notify ? (
          <a href={notify} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 px-5 py-3 text-sm font-bold text-black hover:bg-emerald-400 transition-colors"><Bell size={16} aria-hidden /> Tell me when it opens</a>
        ) : null}
      </div>
    </div>
  );
}

// /courses (SCP-162): three tabs, Courses / Learning paths / Live cohorts. The tab is kept in the address bar (#paths, #live).
export default function CoursesShowcase({ courses, whatsappNumber }: { courses: GridCourse[]; whatsappNumber: string }) {
  const [tab, setTab] = useState<CoursesTab>('courses');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  useEffect(() => {
    const read = () => setTab(tabFromHash(window.location.hash));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const choose = (id: CoursesTab) => {
    setTab(id);
    window.history.replaceState(null, '', id === 'courses' ? window.location.pathname + window.location.search : `#${id}`);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = COURSES_TABS.findIndex((t) => t.id === tab);
    const next = COURSES_TABS[(i + step + COURSES_TABS.length) % COURSES_TABS.length];
    choose(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  const { all, live } = catalogTabs(courses);
  const list = tab === 'live' ? live : all;
  return (
    <div id="catalog-tabs" className="w-full max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div role="tablist" aria-label="Browse by" onKeyDown={onKey} className="flex w-fit max-w-full overflow-x-auto rounded-full border border-white/10 bg-white/[0.03] p-1">
          {COURSES_TABS.map((t) => (
            <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={t.id === tab} aria-controls="catalog-panel" tabIndex={t.id === tab ? 0 : -1} onClick={() => choose(t.id)}
              className={`relative shrink-0 rounded-full px-4 sm:px-5 py-2 text-sm font-bold transition-colors ${t.id === tab ? 'text-black' : 'text-stone-300 hover:text-white'}`}>
              {t.id === tab && <motion.span layoutId="catalog-tab" aria-hidden className="absolute inset-0 rounded-full bg-amber-500" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
        {tab !== 'paths' && (
          <div role="group" aria-label="Show prices in" className="flex gap-2">
            {(['INR', 'USD'] as const).map((code) => (
              <button key={code} type="button" aria-pressed={currency === code} onClick={() => setCurrency(code)}
                className={`px-4 py-1.5 rounded-full text-sm font-bold border transition-colors ${currency === code ? 'bg-amber-500 border-amber-500 text-black' : 'bg-white/5 border-white/20 text-stone-300 hover:bg-white/10'}`}>
                {code === 'INR' ? '₹ INR' : '$ USD'}
              </button>
            ))}
          </div>
        )}
      </div>
      <div id="catalog-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="flex flex-col gap-6">
        {tab === 'paths' ? <Paths whatsappNumber={whatsappNumber} />
          : list.length > 0 ? list.map((c) => <CoursePanel key={`${tab}-${c.id}`} course={c} currency={currency} whatsappNumber={whatsappNumber} />)
          : <div className={PANEL}><p className="text-stone-300">{tab === 'live' ? 'No live cohort is planned right now.' : 'No courses are listed right now.'} New ones are announced on WhatsApp first.</p></div>}
      </div>
    </div>
  );
}
