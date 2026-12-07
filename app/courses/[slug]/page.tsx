import { notFound } from 'next/navigation';
import { getCourse, getSupport } from '@/lib/catalog/catalog';
import CourseSalesView from '@/components/catalog/CourseSalesView';
import { auth } from '@clerk/nextjs/server';
import { hasCourseAccess } from '@/lib/learnerApi';
import { canOpenSalesPage } from '@/lib/courseAccess';
import { loadCatalog } from '@/lib/labs/learnerStore';
import { practiceTrack } from '@/lib/labs/learner';

export default async function CourseSalesPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const course = await getCourse(params.slug);
  const support = await getSupport();

  if (!course) {
    notFound();
  }

  // A hidden (unlisted) course, an old live cohort, has no public page: only its learners and the admin can open it; everyone else gets "not found". Any error is a refusal.
  if (course.listed === false) {
    const { userId } = await auth();
    const hasAccess = userId ? await hasCourseAccess(userId, course.slug).catch(() => false) : false;
    if (!canOpenSalesPage({ listed: false, hasAccess })) notFound();
  }

  // "Practice this course" (Open Labs L6): a published lab track tied to this course. Labs never block the sales page, so any error means no link.
  const practice = practiceTrack(await loadCatalog().catch(() => []), course.slug);

  return <CourseSalesView course={course} support={support} practice={practice} />;
}
