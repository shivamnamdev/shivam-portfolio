import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { DEFAULT_SITE_URL, SITE_HOST, SITE_URL, resolveSiteUrl } from '../../lib/siteUrl';

test.describe('site address', () => {
  test('SITEURL-UNIT-001 unset or blank gives the current domain', () => {
    for (const raw of [undefined, '', '   ']) expect(resolveSiteUrl(raw)).toBe('https://shivamnamdev.com');
    expect(DEFAULT_SITE_URL).toBe('https://shivamnamdev.com');
  });

  test('SITEURL-UNIT-002 a good address is reduced to its origin', () => {
    for (const raw of ['https://academy.shivamnamdev.com', 'https://academy.shivamnamdev.com/', '  https://Academy.ShivamNamdev.com  '])
      expect(resolveSiteUrl(raw)).toBe('https://academy.shivamnamdev.com');
  });

  test('SITEURL-UNIT-003 http is accepted for this machine only', () => {
    expect(resolveSiteUrl('http://localhost:3000')).toBe('http://localhost:3000');
    expect(resolveSiteUrl('http://127.0.0.1:3101/')).toBe('http://127.0.0.1:3101');
    for (const raw of ['http://academy.shivamnamdev.com', 'http://localhost.example.com']) expect(() => resolveSiteUrl(raw)).toThrow(/must use https/);
  });

  test('SITEURL-UNIT-004 anything that is not a bare origin is refused', () => {
    for (const raw of ['academy.shivamnamdev.com', '//academy.shivamnamdev.com']) expect(() => resolveSiteUrl(raw)).toThrow(/not a full address/);
    expect(() => resolveSiteUrl('ftp://academy.shivamnamdev.com')).toThrow(/must use https/);
    expect(() => resolveSiteUrl('https://user:pw@academy.shivamnamdev.com')).toThrow(/user name or password/);
    for (const raw of ['https://shivamnamdev.com/academy', 'https://shivamnamdev.com/?a=1', 'https://shivamnamdev.com/?', 'https://shivamnamdev.com/#top'])
      expect(() => resolveSiteUrl(raw)).toThrow(/path, query or #/);
  });

  test('SITEURL-UNIT-005 the host matches the address', () => {
    expect(SITE_HOST).toBe(new URL(SITE_URL).host);
  });

  test('SITEURL-UNIT-006 the app does not hard-code the address', () => {
    const files = ['app/layout.tsx', 'app/api/verify-payment/route.ts', 'app/api/webhooks/clerk/route.ts', 'lib/adminApi/emailTemplates.ts',
      'lib/adminApi/notifications.ts', 'app/api-docs/ApiDocsClient.tsx', 'app/learning/[slug]/page.tsx', 'app/privacy/page.tsx'];
    for (const file of files) {
      const text = readFileSync(join(process.cwd(), file), 'utf8');
      expect(text, file).not.toMatch(/https?:\/\/(www\.)?shivamnamdev\.com/);
      expect(text, file).toMatch(/\bSITE_(URL|HOST)\b/);
    }
  });
});
