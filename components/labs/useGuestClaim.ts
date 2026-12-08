'use client';
// Section 3a: after a guest signs in, their kept submission (sessionStorage) is sent once with claim: true; the server re-grades and saves it.
import { useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/nextjs';
import { clearGuest, readGuest } from '@/lib/labs/learner';

// `enabled` false (the admin's learner preview): nothing is claimed or sent.
export function useGuestClaim(onClaimed?: (slug: string) => void, enabled = true) {
  const { isSignedIn, isLoaded } = useUser();
  const [note, setNote] = useState<string | null>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (!enabled || !isLoaded || !isSignedIn || sent.current) return;
    const kept = readGuest(window.sessionStorage, Date.now());
    if (!kept) return;
    sent.current = true;
    clearGuest(window.sessionStorage);   // sent once, whatever happens
    fetch(`/api/labs/challenges/${encodeURIComponent(kept.slug)}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: kept.code, claim: true }) })
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && j.data?.saved) { setNote(`Your answer was saved: ${j.data.passed} of ${j.data.total} tests pass.`); onClaimed?.(kept.slug); }
      })
      .catch(() => { /* nothing saved; the learner just continues */ });
  }, [enabled, isLoaded, isSignedIn, onClaimed]);
  return note;
}
