'use client';
import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { CONTACT_TOPICS, contactSubject, type ContactTopicId } from '@/lib/contactForm';

const FIELD = 'w-full px-5 py-4 rounded-xl border border-white/10 bg-black/50 text-white focus:outline-none focus:border-amber-500 transition-all';
const LABEL = 'block text-sm font-bold text-stone-400 mb-2';

// The contact form (SCP-162). Sending is unchanged (POST /api/send-email, honeypot field "website"); the chosen topic sets the mail's subject.
export default function ContactForm() {
  const [topic, setTopic] = useState<ContactTopicId>('choosing');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setIsSubmitting(true);
    setErrorMsg('');
    const data = new FormData(form);
    try {
      const response = await fetch('/api/send-email', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: data.get('name'), email: data.get('email'), message: data.get('message'), website: data.get('website'), subject: contactSubject(topic) }),
      });
      const result = await response.json();
      if (result.success) { setIsSuccess(true); form.reset(); }
      else setErrorMsg('Something went wrong sending the email.');
    } catch { setErrorMsg('Network error. Please try again.'); }
    finally { setIsSubmitting(false); }
  };

  if (isSuccess) {
    return (
      <div role="status" className="flex flex-col items-center justify-center py-14 text-center">
        <div className="w-20 h-20 bg-green-500/20 border border-green-500/50 rounded-full flex items-center justify-center mb-6"><CheckCircle2 size={40} className="text-green-400" aria-hidden /></div>
        <h3 className="text-3xl font-black text-white mb-3">Message Sent!</h3>
        <p className="text-stone-400">I will get back to you within 24 hours.</p>
        <button type="button" onClick={() => setIsSuccess(false)} className="mt-8 text-amber-500 font-bold hover:text-amber-400 transition-colors">Send another message</button>
      </div>
    );
  }
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5 text-left">
      {/* Honeypot: hidden from people, filled in by spam bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <fieldset>
        <legend className={LABEL}>What is it about?</legend>
        <div className="flex flex-wrap gap-2">
          {CONTACT_TOPICS.map((t) => (
            <label key={t.id} className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-amber-400 ${t.id === topic ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-white/10 text-stone-300 hover:border-white/30'}`}>
              <input type="radio" name="topic" value={t.id} checked={t.id === topic} onChange={() => setTopic(t.id)} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div><label className={LABEL} htmlFor="contact-name">Full Name</label><input id="contact-name" type="text" name="name" required autoComplete="name" className={FIELD} placeholder="Your name" /></div>
      <div><label className={LABEL} htmlFor="contact-email">Email Address</label><input id="contact-email" type="email" name="email" required autoComplete="email" className={FIELD} placeholder="you@example.com" /></div>
      <div><label className={LABEL} htmlFor="contact-message">Message</label><textarea id="contact-message" name="message" required rows={5} className={`${FIELD} resize-none`} placeholder="I know a little Excel and want to move into testing. Where do I start?" /></div>
      {errorMsg && <p role="alert" className="text-red-400 text-sm font-medium">{errorMsg}</p>}
      <button type="submit" disabled={isSubmitting} className="mt-2 w-full py-4 rounded-full bg-amber-500 text-black font-black text-lg hover:bg-amber-400 transition-colors disabled:opacity-70">
        {isSubmitting ? 'Sending...' : 'Send Message'}
      </button>
    </form>
  );
}
