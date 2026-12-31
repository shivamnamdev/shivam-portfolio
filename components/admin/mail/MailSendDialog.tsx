'use client';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/components/admin/useAdminApi';
import { ConfirmDialog, ErrorNote, Spinner } from '@/components/admin/ui';
import { canConfirmSend } from '@/lib/adminUi/engagement';
import { mailRecipientsBody, mailSendBody, mailTargetText, type MailForm, type MailTarget } from '@/lib/adminUi/mail';
import type { Failure } from '@/lib/adminUi/client';

type Recipients = { target: MailTarget; count: number; sample: Array<{ name: string; email: string | null }>; sampleSize: number; caps: { announcement: number; daily: number }; blocker: string | null };
export type MailSent = { sent: number; failed: number; skipped: number; id: string };

// The explicit send. It asks the server for the count, a sample of at most 5 and both limits, shows them, and enables the button only after
// "I checked the recipients". The count the owner saw goes back with the send; the server refuses if it changed. Every click on the button
// makes a new request id, so a double click or a retry cannot send the mail twice.
export default function MailSendDialog({ form, onClose, onSent }: { form: MailForm; onClose: () => void; onSent: (r: MailSent) => void }) {
  const [rec, setRec] = useState<Recipients | null>(null);
  const [loadFailure, setLoadFailure] = useState<Failure | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const cancel = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const r = await adminFetch<Recipients>('/mail/recipients', { method: 'POST', body: mailRecipientsBody(form) });
      if (!live) return;
      if (!r.ok) setLoadFailure(r.failure); else setRec(r.data);
    })();
    return () => { live = false; };
  }, [form]);

  async function send() {
    if (!rec) return;
    setBusy(true); setFailure(null);
    const r = await adminFetch<MailSent>('/mail/send', { method: 'POST', body: mailSendBody(form, crypto.randomUUID(), rec.count) });
    setBusy(false);
    if (r.ok) onSent(r.data); else setFailure(r.failure);
  }
  const blocker = rec ? rec.blocker : 'Loading the recipients…';
  return (
    <ConfirmDialog title={`E-mail "${form.title.trim()}"?`} confirmLabel="Send e-mail now" busy={busy} confirmDisabled={!rec || !canConfirmSend(checked, blocker)} onCancel={cancel} onConfirm={send} body={
      <div className="space-y-3">
        {!rec && !loadFailure && <Spinner label="Loading the recipients" />}
        <ErrorNote failure={loadFailure} />
        {rec && (
          <>
            <p>This sends <strong>one e-mail to each person right now</strong>. It cannot be undone and it does not appear in anyone&apos;s bell.</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-white/5 p-3 text-xs">
              <dt className="text-stone-400">Who</dt><dd>{mailTargetText(rec.target)}</dd>
              <dt className="text-stone-400">People reached</dt><dd data-testid="recipient-count"><strong>{rec.count}</strong></dd>
              <dt className="text-stone-400">Limit for one mail</dt><dd>{rec.caps.announcement}</dd>
              <dt className="text-stone-400">Limit for the whole day</dt><dd>{rec.caps.daily} (the contact form uses it too)</dd>
            </dl>
            {rec.sample.length > 0
              ? <div><p className="text-xs text-stone-400">A sample of {Math.min(rec.sample.length, rec.sampleSize)} recipients:</p><ul data-testid="recipient-sample" className="mt-1 list-disc pl-5 text-xs">{rec.sample.map((p, i) => <li key={i}>{p.name || 'No name'} ({p.email ?? 'no e-mail'})</li>)}</ul></div>
              : <p className="text-xs text-stone-400">{rec.target.kind === 'all' ? 'Everyone who has signed up receives it; no sample is listed for this target.' : 'No sample is available for this target.'}</p>}
            {rec.blocker && <p role="alert" className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200">{rec.blocker}</p>}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={checked} disabled={!!rec.blocker} onChange={(e) => setChecked(e.target.checked)} className="mt-1" /> I checked the recipients</label>
          </>
        )}
        <ErrorNote failure={failure} />
      </div>
    } />
  );
}
