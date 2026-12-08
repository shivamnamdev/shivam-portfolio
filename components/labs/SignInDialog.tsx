'use client';
// Shown when a guest asks to sign in, or moves on after a Submit (docs/architecture/labs-open-and-solution-points.md). Every lab stays open:
// "Not now" closes it (and, after a Submit, moves on).
import { useEffect, useRef } from 'react';
import { useClerk } from '@clerk/nextjs';

export default function SignInDialog({ open, onClose, result, returnTo }: { open: boolean; onClose: () => void; result?: { passed: number; total: number } | null; returnTo: string }) {
  const { openSignIn, openSignUp } = useClerk();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="labs-signin-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-stone-950 p-6 shadow-2xl">
        <h2 id="labs-signin-title" className="text-xl font-bold text-white">Sign in to save your progress</h2>
        {result
          ? <p className="mt-2 text-sm text-stone-300">You passed <strong className="text-white">{result.passed} of {result.total}</strong> tests. Sign in and this answer is saved as your first attempt.</p>
          : <p className="mt-2 text-sm text-stone-300">Every lab is free and open without an account. Sign in and your answers and scores are saved, and you can open solutions.</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button ref={first} type="button" onClick={() => openSignIn({ forceRedirectUrl: returnTo })} className="rounded-full bg-amber-500 px-5 py-2 text-sm font-bold text-black hover:bg-amber-400">Sign in</button>
          <button type="button" onClick={() => openSignUp({ forceRedirectUrl: returnTo })} className="rounded-full border border-white/20 px-5 py-2 text-sm font-bold text-white hover:bg-white/10">Create account</button>
          <button type="button" onClick={onClose} className="ml-auto rounded-full px-4 py-2 text-sm text-stone-400 hover:text-white">Not now</button>
        </div>
      </div>
    </div>
  );
}
