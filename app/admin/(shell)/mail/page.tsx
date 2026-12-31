'use client';
import { useCallback, useState } from 'react';
import { adminFetch, useAdminGet } from '@/components/admin/useAdminApi';
import MailSendDialog, { type MailSent } from '@/components/admin/mail/MailSendDialog';
import { DataTable, ErrorNote, PageHeader, Spinner, buttonClass, ghostButtonClass, inputClass } from '@/components/admin/ui';
import { MAIL_TARGET_LABEL, emptyMailForm, mailHistoryText, mailProblems, mailTargetText, mailTestBody, type MailForm, type MailTarget, type MailTargetKind } from '@/lib/adminUi/mail';
import type { Failure } from '@/lib/adminUi/client';

type HistoryItem = { id: string; title: string; target: MailTarget; emailSentAt: string | null; emailRecipients: number | null };
const label = 'text-xs font-semibold text-stone-400';

export default function MailPage() {
  const cohorts = useAdminGet<{ items: Array<{ slug: string; title: string }> }>('/cohorts?limit=100');
  const history = useAdminGet<{ items: HistoryItem[] }>('/mail/history');
  const [form, setForm] = useState<MailForm>(emptyMailForm);
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const problems = mailProblems(form);
  const set = <K extends keyof MailForm>(k: K, v: MailForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const closeDialog = useCallback(() => setChecking(false), []);

  async function sendTest() {
    setTesting(true); setFailure(null); setNotice(null);
    const r = await adminFetch<{ sent: number }>('/mail/test', { method: 'POST', body: mailTestBody(form) });
    setTesting(false);
    if (r.ok) setNotice('A test e-mail was sent to your own address. Nothing was recorded.'); else setFailure(r.failure);
  }
  function sent(r: MailSent) {
    setChecking(false); setFailure(null);
    setNotice(`Sent ${r.sent} e-mail(s)${r.failed ? `, ${r.failed} failed` : ''}${r.skipped ? `, ${r.skipped} skipped (no address or a repeat)` : ''}.`);
    setForm(emptyMailForm()); void history.reload();
  }
  // The test mail needs only the subject and the message; the target hints do not apply to it.
  const contentProblems = mailProblems({ ...form, targetKind: 'all', targetValue: '' });

  return (
    <div>
      <PageHeader title="Mail" subtitle="Write one e-mail and send it to everyone, a cohort, a plan or one learner. It goes by e-mail only (nothing appears in the bell), once, and you see who it reaches before it is sent." />
      {notice && <p role="status" className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}
      <form aria-label="New mail" className="mb-8 space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4" onSubmit={(e) => { e.preventDefault(); setNotice(null); setChecking(true); }}>
        <label className={`block max-w-md ${label}`}>Who gets it
          <select value={form.targetKind} onChange={(e) => setForm((f) => ({ ...f, targetKind: e.target.value as MailTargetKind, targetValue: '' }))} className={`${inputClass} mt-1 font-normal`}>
            {(Object.keys(MAIL_TARGET_LABEL) as MailTargetKind[]).map((k) => <option key={k} value={k}>{MAIL_TARGET_LABEL[k]}</option>)}
          </select></label>
        {form.targetKind === 'cohort' && <label className={`block max-w-md ${label}`}>Cohort<select value={form.targetValue} onChange={(e) => set('targetValue', e.target.value)} className={`${inputClass} mt-1 font-normal`}><option value="">Choose a cohort</option>{(cohorts.data?.items ?? []).map((c) => <option key={c.slug} value={c.slug}>{c.title} ({c.slug})</option>)}</select></label>}
        {form.targetKind === 'plan' && <label className={`block max-w-md ${label}`}>Plan id<input value={form.targetValue} onChange={(e) => set('targetValue', e.target.value)} className={`${inputClass} mt-1 font-mono font-normal`} /></label>}
        {form.targetKind === 'user' && <label className={`block max-w-md ${label}`}>Learner&apos;s user id (user_...)<input value={form.targetValue} onChange={(e) => set('targetValue', e.target.value)} className={`${inputClass} mt-1 font-mono font-normal`} /></label>}
        <label className={`block ${label}`}>Subject (one line, up to 120 characters)<input value={form.title} maxLength={130} onChange={(e) => set('title', e.target.value)} className={`${inputClass} mt-1 font-normal`} /></label>
        <label className={`block ${label}`}>Message (plain text; a blank line starts a paragraph; **bold** and [label](https://link) work)<textarea rows={8} value={form.body} onChange={(e) => set('body', e.target.value)} className={`${inputClass} mt-1 font-normal`} /></label>
        <label className={`block max-w-md ${label}`}>Link (optional; https, or a path such as /courses; added as &quot;Open on the site&quot;)<input value={form.link} onChange={(e) => set('link', e.target.value)} className={`${inputClass} mt-1 font-normal`} /></label>
        <p className="text-xs text-stone-500">Every mail ends with: &quot;You get this because you have an account at academy.shivamnamdev.com.&quot;</p>
        {problems.length > 0 && form.title && <ul role="alert" className="list-disc rounded-lg bg-amber-500/10 p-3 pl-7 text-xs text-amber-200">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        <ErrorNote failure={failure} />
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={testing || contentProblems.length > 0} className={ghostButtonClass} onClick={sendTest}>{testing ? 'Sending…' : 'Send me a test'}</button>
          <button type="submit" disabled={problems.length > 0} className={buttonClass}>Check recipients…</button>
        </div>
      </form>
      {checking && <MailSendDialog form={form} onClose={closeDialog} onSent={sent} />}

      <h2 className="mb-2 text-sm font-bold text-white">Sent mails</h2>
      <ErrorNote failure={history.failure} />
      {history.loading && !history.data ? <Spinner /> : (
        <DataTable rows={history.data?.items ?? []} rowKey={(n) => n.id} empty="No mail has been sent yet."
          columns={[
            { header: 'Subject', cell: (n) => n.title },
            { header: 'Who', cell: (n) => mailTargetText(n.target) },
            { header: 'Result', cell: (n) => mailHistoryText(n) },
          ]} />
      )}
    </div>
  );
}
