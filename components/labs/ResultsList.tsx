'use client';
// One row per test after Run or Submit. Hidden tests show their name and pass or fail only; sample tests also show expected and actual output.
export type ResultRow = { id: string; name: string; visibility: 'sample' | 'hidden'; pass: boolean; expected?: string; actual?: string; note?: string };

export default function ResultsList({ rows, title }: { rows: ResultRow[]; title: string }) {
  const passed = rows.filter((r) => r.pass).length;
  return (
    <section aria-label={title} data-testid="lab-results" className="space-y-2">
      <p className="text-sm font-bold text-white">{title}: <span className={passed === rows.length ? 'text-emerald-400' : 'text-amber-400'}>{passed} of {rows.length} tests pass</span></p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className={`rounded-lg border p-3 text-sm ${r.pass ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{r.name}{r.visibility === 'hidden' && <span className="ml-2 text-xs font-normal text-stone-500">hidden test</span>}</span>
              <span className={`text-xs font-bold ${r.pass ? 'text-emerald-400' : 'text-red-400'}`}>{r.pass ? 'Pass' : 'Fail'}</span>
            </div>
            {r.note && <p className="mt-2 text-xs text-stone-300">{r.note}</p>}
            {r.visibility === 'sample' && !r.pass && !r.note && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {r.expected !== undefined && <div><p className="text-xs text-stone-500">Expected</p><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-black/50 p-2 font-mono text-xs text-stone-200">{r.expected}</pre></div>}
                <div><p className="text-xs text-stone-500">Your output</p><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-black/50 p-2 font-mono text-xs text-stone-200">{r.actual ?? ''}</pre></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
