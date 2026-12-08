'use client';
// A challenge statement: plain text and ``` code blocks, always rendered as text nodes (never HTML), see lib/labs/learner.ts splitStatement.
import { splitStatement } from '@/lib/labs/learner';

export default function Statement({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`space-y-3 text-sm leading-relaxed text-stone-300 ${className}`}>
      {splitStatement(text).map((s, i) => s.type === 'code'
        ? <pre key={i} className="overflow-x-auto rounded-lg border border-white/10 bg-black/60 p-3 font-mono text-xs text-amber-100" data-lang={s.lang || undefined}><code>{s.text}</code></pre>
        : <p key={i} className="whitespace-pre-wrap break-words">{s.text}</p>)}
    </div>
  );
}
