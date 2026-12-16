// lib/contactForm.ts
// The topics of the contact form. The chosen topic becomes the subject of the mail the owner receives. Pure, unit-tested in tests/unit/contact-form.spec.ts.

export const CONTACT_TOPICS = [
  { id: "choosing", label: "Choosing a course" },
  { id: "enrolled", label: "I'm enrolled and need help" },
  { id: "payment", label: "Payment or refund" },
  { id: "team", label: "Training for a team" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopicId = (typeof CONTACT_TOPICS)[number]["id"];

const DEFAULT_SUBJECT = "New General Inquiry from Contact Page";

export function contactSubject(topicId: string): string {
  const topic = CONTACT_TOPICS.find((t) => t.id === topicId);
  return !topic || topic.id === "other" ? DEFAULT_SUBJECT : `Contact page: ${topic.label}`;
}
