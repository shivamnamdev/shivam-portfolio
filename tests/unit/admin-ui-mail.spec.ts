import { test, expect } from '@playwright/test';
import { MAIL_TARGET_LABEL, emptyMailForm, mailHistoryText, mailProblems, mailRecipientsBody, mailSendBody, mailTargetFromForm, mailTargetText, mailTestBody, type MailForm } from '../../lib/adminUi/mail';
import { mailRecipientsShape, mailSendShape, mailTestShape } from '../../lib/adminApi/mail';
import { parseObject } from '../../lib/adminApi/validate';
import { NAV, isActive } from '../../lib/adminUi/nav';
import fs from 'node:fs';

// Unit level (Mail screen): the form rules and request bodies behind the screen, run through the server's own shapes so the hints cannot drift. No browser.
const ID = '3f2b8c1e-5d4a-4c1b-9e7f-0a1b2c3d4e5f';
const form = (extra: Partial<MailForm> = {}): MailForm => ({ ...emptyMailForm(), title: 'The academy has a new home', body: 'Hi,\n\nSee **academy.shivamnamdev.com**.', ...extra });

test.describe('Admin UI mail @regression', () => {
  test('[MAIL-UI-001] an empty form has hints; a filled form for everyone has none', () => {
    expect(mailProblems(emptyMailForm()).length).toBeGreaterThan(0);
    expect(mailProblems(form())).toEqual([]);
    expect(mailProblems(form({ link: '/courses' }))).toEqual([]);
    expect(MAIL_TARGET_LABEL).toEqual({ all: 'Everyone', cohort: 'Learners of one cohort', plan: 'Learners on one plan', user: 'One learner' });
  });

  test('[MAIL-UI-002] the hints name the subject, the message, the link and the target', () => {
    expect(mailProblems(form({ title: '' })).join(' ')).toMatch(/subject is required/);
    expect(mailProblems(form({ title: 'a\nb' })).join(' ')).toMatch(/one line/);
    expect(mailProblems(form({ title: '<b>' })).join(' ')).toMatch(/plain text/);
    expect(mailProblems(form({ title: 'x'.repeat(121) })).join(' ')).toMatch(/at most 120/);
    expect(mailProblems(form({ body: '  ' })).join(' ')).toMatch(/message is required/);
    expect(mailProblems(form({ body: 'x'.repeat(2001) })).join(' ')).toMatch(/at most 2000/);
    expect(mailProblems(form({ link: 'javascript:alert(1)' })).join(' ')).toMatch(/https link/);
    expect(mailProblems(form({ targetKind: 'cohort', targetValue: '' })).join(' ')).toMatch(/Choose the cohort/);
    expect(mailProblems(form({ targetKind: 'cohort', targetValue: 'python-batch-1' }))).toEqual([]);
    expect(mailProblems(form({ targetKind: 'plan', targetValue: '' })).join(' ')).toMatch(/plan id/);
    expect(mailProblems(form({ targetKind: 'user', targetValue: 'abc' })).join(' ')).toMatch(/user_/);
    expect(mailProblems(form({ targetKind: 'user', targetValue: 'user_2abcDEF' }))).toEqual([]);
  });

  test('[MAIL-UI-003] the request bodies are accepted by the server shapes (drift guard) and trim what they should', () => {
    for (const f of [form(), form({ targetKind: 'cohort', targetValue: ' python-batch-1 ' }), form({ targetKind: 'plan', targetValue: 'pro' }), form({ targetKind: 'user', targetValue: 'user_2abcDEF', link: ' /courses ' })]) {
      expect(parseObject(mailSendBody(f, ID, 12), mailSendShape)).toMatchObject({ requestId: ID, expectedCount: 12 });
      expect(parseObject(mailRecipientsBody(f), mailRecipientsShape)).toBeTruthy();
      expect(parseObject(mailTestBody(f), mailTestShape)).toBeTruthy();
    }
    expect(mailTargetFromForm({ targetKind: 'cohort', targetValue: ' x ' })).toEqual({ kind: 'cohort', cohortSlug: 'x' });
    expect(mailSendBody(form({ title: '  Hello  ', link: '  ' }), ID, 3)).toEqual({ requestId: ID, title: 'Hello', body: 'Hi,\n\nSee **academy.shivamnamdev.com**.', target: { kind: 'all' }, expectedCount: 3 });
    expect(mailTestBody(form())).not.toHaveProperty('target');
    expect(mailTestBody(form())).not.toHaveProperty('to');
  });

  test('[MAIL-UI-004] texts: who, and the history line', () => {
    expect(mailTargetText({ kind: 'all' })).toBe('Everyone');
    expect(mailTargetText({ kind: 'cohort', cohortSlug: 'x' })).toBe('Cohort x');
    expect(mailTargetText({ kind: 'user', userId: 'user_1' })).toBe('Learner user_1');
    expect(mailHistoryText({ emailRecipients: 12, emailSentAt: '2026-12-31T10:00:00Z' })).toBe('Sent to 12 on 2026-12-31');
    expect(mailHistoryText({ emailRecipients: null, emailSentAt: '2026-12-31T10:00:00Z' })).toBe('Sent to 0 on 2026-12-31');
    expect(mailHistoryText({ emailRecipients: null, emailSentAt: null })).toBe('Not sent');
  });

  test('[MAIL-UI-005] Mail sits in the Engagement menu next to Notifications and has a page', () => {
    const i = NAV.findIndex((n) => n.href === '/admin/mail');
    expect(i).toBeGreaterThan(-1);
    expect(NAV[i]).toMatchObject({ label: 'Mail', group: 'Engagement', ready: true });
    expect(NAV[i - 1].href).toBe('/admin/notifications');
    expect(isActive('/admin/mail', '/admin/mail')).toBe(true);
    expect(isActive('/admin/mail-x', '/admin/mail')).toBe(false);
    expect(fs.existsSync('app/admin/(shell)/mail/page.tsx')).toBe(true);
  });

  test('[MAIL-UI-006] the dialog gets a new request id on every send click and sends back the count it showed', () => {
    const src = fs.readFileSync('components/admin/mail/MailSendDialog.tsx', 'utf8');
    expect(src).toContain('crypto.randomUUID()');
    expect(src).toContain('mailSendBody(form, crypto.randomUUID(), rec.count)');
    expect(src).toContain('canConfirmSend(checked, blocker)');
    expect(src).not.toMatch(/useState\(\s*crypto/);      // the id is made at the click, never kept from an earlier render
  });
});
