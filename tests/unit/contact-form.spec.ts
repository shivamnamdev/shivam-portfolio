import { test, expect } from '@playwright/test';
import { CONTACT_TOPICS, contactSubject } from '../../lib/contactForm';

// Unit level: the subject of the mail the contact form sends. No network.
test.describe('Contact form subject @unit', () => {
  test('[CONTACT-UNIT-001] a topic becomes the subject', () => {
    expect(contactSubject('payment')).toBe('Contact page: Payment or refund');
    expect(contactSubject('team')).toBe('Contact page: Training for a team');
  });
  test('[CONTACT-UNIT-002] "Something else" keeps the subject the page always sent', () => {
    expect(contactSubject('other')).toBe('New General Inquiry from Contact Page');
  });
  test('[CONTACT-UNIT-003] an unknown or empty topic cannot set the subject', () => {
    for (const id of ['', 'nope', 'You won a prize\r\nBcc: x@y.z']) expect(contactSubject(id)).toBe('New General Inquiry from Contact Page');
  });
  test('[CONTACT-UNIT-004] topic ids are unique and every subject fits the mail route limit of 200', () => {
    expect(new Set(CONTACT_TOPICS.map((t) => t.id)).size).toBe(CONTACT_TOPICS.length);
    for (const t of CONTACT_TOPICS) expect(contactSubject(t.id).length).toBeLessThanOrEqual(200);
  });
});
