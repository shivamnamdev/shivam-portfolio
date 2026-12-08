'use client';
// /labs/{track}/{slug}: one challenge (docs/architecture/open-labs.md sections 3, 3a, 15 and 16). The page is components/labs/LabChallenge.tsx,
// shared with the admin's learner preview at /preview/labs/{track}/{slug}.
import LabChallenge from '@/components/labs/LabChallenge';

export default function ChallengePage() {
  return <LabChallenge />;
}
