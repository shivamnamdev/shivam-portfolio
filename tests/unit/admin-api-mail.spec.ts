import { test, expect } from '@playwright/test';
import { MAIL_FOOTER, checkMailSend, mailBlocker, mailRecipientsShape, mailRecord, mailRequestKey, mailSendShape, mailTestShape, renderMail, testAddress } from '../../lib/adminApi/mail';
import { SITE, learnerVisible, statusOf } from '../../lib/adminApi/notifications';
import { parseObject } from '../../lib/adminApi/validate';
import { ApiError } from '../../lib/adminApi/envelope';
import { roleCan } from '../../lib/adminApi/permissions';

// Unit level (Mail screen, docs/architecture/admin-mail.md): shapes, record, send checks, e-mail text, test address, permission. No database, no network.
const refusal = (fn: () => unknown): ApiError => { try { fn(); } catch (e) { return e as ApiError; } throw new Error('expected a refusal'); };
const NOW = new Date('2026-12-31T12:00:00.000Z');
const ID = '3f2b8c1e-5d4a-4c1b-9e7f-0a1b2c3d4e5f';
const good = { requestId: ID, title: 'The academy has a new home', body: 'Hi,\n\nSee **academy.shivamnamdev.com**.', target: { kind: 'all' }, expectedCount: 40 };

test.describe('Admin Mail screen @regression', () => {
  test('[MAIL-UNIT-001] the send shape accepts every learner target and a link, and trims nothing it should keep', () => {
    expect(parseObject(good, mailSendShape)).toMatchObject({ requestId: ID, target: { kind: 'all' }, expectedCount: 40 });
    for (const target of [{ kind: 'cohort', cohortSlug: 'python-batch-1' }, { kind: 'plan', planId: 'pro' }, { kind: 'user', userId: 'user_2abcDEF' }]) {
      expect(parseObject({ ...good, target }, mailSendShape)).toMatchObject({ target });
    }
    expect(parseObject({ ...good, link: '/courses' }, mailSendShape)).toMatchObject({ link: '/courses' });
    expect(parseObject({ target: { kind: 'all' } }, mailRecipientsShape)).toMatchObject({ target: { kind: 'all' } });
    expect(parseObject({ title: 'Test', body: 'Hello' }, mailTestShape)).toMatchObject({ title: 'Test' });
  });

  test('[MAIL-UNIT-002] the send shape refuses admins as a target, a bad request id, no count, a line break in the title, a script link and unknown fields', () => {
    expect(refusal(() => parseObject({ ...good, target: { kind: 'admins' } }, mailSendShape)).status).toBe(400);
    for (const bad of ['', 'abc', 123, '3f2b8c1e-5d4a-4c1b-9e7f']) expect(refusal(() => parseObject({ ...good, requestId: bad }, mailSendShape)).status, String(bad)).toBe(400);
    for (const bad of [0, -1, 1.5, '40', undefined]) expect(refusal(() => parseObject({ ...good, expectedCount: bad }, mailSendShape)).status, String(bad)).toBe(400);
    expect(refusal(() => parseObject({ ...good, title: 'Hi\r\nBcc: x@y.com' }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, title: '' }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, title: 'x'.repeat(121) }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, body: '' }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, body: 'x'.repeat(2001) }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, link: 'javascript:alert(1)' }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, link: '//evil.example' }, mailSendShape)).status).toBe(400);
    expect(refusal(() => parseObject({ ...good, to: 'someone@example.com' }, mailSendShape)).status).toBe(400);      // no recipient list from the request
    expect(refusal(() => parseObject({ title: 'T', body: 'B', to: 'someone@example.com' }, mailTestShape)).status).toBe(400);   // a test mail has no address field
  });

  test('[MAIL-UNIT-003] the record of a sent mail is already expired, so a learner can never see it in the bell', () => {
    const r = mailRecord({ title: good.title, body: good.body, target: { kind: 'all' } }, NOW);
    expect(r.type).toBe('announcement');
    expect(r.channels).toEqual(['email', 'inbox']);
    expect(statusOf(r, NOW)).toBe('expired');
    expect(learnerVisible({ type: r.type, publishAt: r.publishAt, expiresAt: r.expiresAt }, NOW)).toBe(false);
    expect(learnerVisible({ type: r.type, publishAt: r.publishAt, expiresAt: r.expiresAt }, new Date(NOW.getTime() + 3600_000))).toBe(false);
    expect(Date.parse(r.expiresAt as string)).toBeGreaterThan(Date.parse(r.publishAt));
    expect(mailRecord({ title: 'T', body: 'B', link: '/courses', target: { kind: 'cohort', cohortSlug: 'x' } }, NOW)).toMatchObject({ link: '/courses', target: { kind: 'cohort', cohortSlug: 'x' } });
  });

  test('[MAIL-UNIT-004] the send checks: equal count passes, a changed count is a 409, nobody and over the cap are 422, and the cap itself is allowed', () => {
    expect(() => checkMailSend(40, 40, 50)).not.toThrow();
    expect(() => checkMailSend(50, 50, 50)).not.toThrow();                  // exactly the cap
    expect(refusal(() => checkMailSend(51, 51, 50)).status).toBe(422);      // one over
    expect(refusal(() => checkMailSend(51, 51, 50)).message).toContain('announcement-email-cap');
    expect(refusal(() => checkMailSend(41, 40, 50)).status).toBe(409);      // the audience grew after the owner looked
    expect(refusal(() => checkMailSend(39, 40, 50)).status).toBe(409);
    expect(refusal(() => checkMailSend(0, 0, 50)).status).toBe(422);
  });

  test('[MAIL-UNIT-005] the blocker text names what stops the send, and is empty when nothing does', () => {
    expect(mailBlocker(40, 50, 200)).toBeNull();
    expect(mailBlocker(50, 50, 200)).toBeNull();
    expect(mailBlocker(0, 50, 200)).toContain('nobody');
    expect(mailBlocker(51, 50, 200)).toContain('limit for one announcement is 50');
    expect(mailBlocker(60, 100, 50)).toContain("whole day's limit of 50");
  });

  test('[MAIL-UNIT-006] the mail text: one-line subject, escaped body, site link after the text, footer last, no formatting from a value', () => {
    const m = renderMail({ title: 'Class\r\nBcc: x@y.com', body: '<script>alert(1)</script> Hello **all**\n\nSecond paragraph', link: '/courses' });
    expect(m.subject).toBe('Class Bcc: x@y.com');
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('&lt;script&gt;');
    expect(m.html).toContain('<strong>all</strong>');
    expect(m.html).toContain(`<a href="${SITE}/courses">Open on the site</a>`);
    expect(m.text).toContain(`Open on the site (${SITE}/courses)`);
    expect(m.text.trim().endsWith(MAIL_FOOTER)).toBe(true);
    expect(m.text.indexOf('Open on the site')).toBeLessThan(m.text.indexOf(MAIL_FOOTER));
    expect(m.html.indexOf('Open on the site')).toBeLessThan(m.html.indexOf('You get this because'));
    expect(MAIL_FOOTER).toContain('academy.shivamnamdev.com');
    expect(renderMail({ title: 'T', body: 'B' }).text).not.toContain('Open on the site');
    expect(renderMail({ title: 'T', body: 'B', link: 'https://academy.shivamnamdev.com/labs' }).html).toContain('href="https://academy.shivamnamdev.com/labs"');
  });

  test('[MAIL-UNIT-007] the test mail goes to the owner only: it needs an address and takes none from the request', () => {
    expect(testAddress({ email: 'owner@example.com' })).toBe('owner@example.com');
    expect(refusal(() => testAddress({ email: null })).status).toBe(422);
    expect(refusal(() => testAddress(undefined)).status).toBe(422);
  });

  test('[MAIL-UNIT-008] one send per click: the request key is stable per id and differs between ids', () => {
    expect(mailRequestKey(ID)).toBe(`mail-request:${ID}`);
    expect(mailRequestKey(ID.toUpperCase())).toBe(mailRequestKey(ID));
    expect(mailRequestKey('4f2b8c1e-5d4a-4c1b-9e7f-0a1b2c3d4e5f')).not.toBe(mailRequestKey(ID));
    expect(parseObject({ ...good, requestId: ID.toUpperCase() }, mailSendShape)).toMatchObject({ requestId: ID });   // stored lower case
  });

  test('[MAIL-UNIT-009] only the owner may send: the permission is notifications:send, which no API key holds', () => {
    expect(roleCan('owner', 'notifications:send')).toBe(true);
    expect(roleCan('key-admin', 'notifications:send')).toBe(false);
    expect(roleCan('key-staff', 'notifications:send')).toBe(false);
  });
});
