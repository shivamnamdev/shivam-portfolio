'use client';
// /labs/{track}/{slug}: one challenge (docs/architecture/open-labs.md sections 3, 3a, 15 and 16). The page is components/labs/LabChallenge.tsx,
// shared with the admin's learner preview at /preview/labs/{track}/{slug}.
// Keyed by the question: the ‹ › arrows and "Next question" move between questions on this same route, and each must start fresh.
import { useParams } from 'next/navigation';
import LabChallenge from '@/components/labs/LabChallenge';

export default function ChallengePage() {
  const { track, slug } = useParams<{ track: string; slug: string }>();
  return <LabChallenge key={`${track}/${slug}`} />;
}
