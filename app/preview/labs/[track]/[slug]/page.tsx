'use client';
// /preview/labs/{track}/{slug}: the admin's learner preview of a challenge's DRAFT (docs/architecture/labs-import-and-preview.md section 4).
// app/preview/layout.tsx lets only the admin in; the draft read (?draft=1) checks again on the server.
import { useParams } from 'next/navigation';
import LabChallenge from '@/components/labs/LabChallenge';

export default function PreviewChallengePage() {
  const { track, slug } = useParams<{ track: string; slug: string }>();
  return <LabChallenge key={`${track}/${slug}`} preview />;
}
