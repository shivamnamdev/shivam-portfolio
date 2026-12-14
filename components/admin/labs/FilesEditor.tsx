'use client';
import { ghostButtonClass, inputClass } from '@/components/admin/ui';
import type { FileRow } from '@/lib/adminUi/labs';
import { LIMITS } from '@/lib/labs/types';

// The files of a Python lab (docs/architecture/labs-multi-file.md): name and text per file. Used for the lab's starting files and for one test's own files.
export default function FilesEditor({ rows, onChange, label }: { rows: FileRow[]; onChange: (rows: FileRow[]) => void; label: string }) {
  const set = (i: number, patch: Partial<FileRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((n, r) => n + r.text.length, 0);
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="rounded-lg border border-white/10 bg-black/20 p-3">
          <div className="flex items-end gap-2">
            <label className="block flex-1 text-xs font-semibold text-stone-400">File name
              <input value={r.name} maxLength={LIMITS.fileName} placeholder="data.txt" onChange={(e) => set(i, { name: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} /></label>
            <button type="button" className={ghostButtonClass} onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`Remove file ${i + 1}`}>Remove</button>
          </div>
          <label className="mt-2 block text-xs font-semibold text-stone-400">Text of the file
            <textarea rows={3} value={r.text} onChange={(e) => set(i, { text: e.target.value })} className={`${inputClass} mt-1 font-mono font-normal`} spellCheck={false} /></label>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button type="button" className={ghostButtonClass} disabled={rows.length >= LIMITS.files} onClick={() => onChange([...rows, { name: '', text: '' }])}>Add a file</button>
        <span className="text-xs text-stone-500">{rows.length} of {LIMITS.files} files, {total.toLocaleString()} of {LIMITS.filesTotal.toLocaleString()} characters</span>
      </div>
    </div>
  );
}
