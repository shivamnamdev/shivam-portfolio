import { test, expect } from '@playwright/test';
import { whatsappLink } from '../../lib/homeLinks';

// Unit level: the "Tell me when it opens" WhatsApp links on the home page (SCP-138). No network.
test.describe('Home page WhatsApp links @unit', () => {
  test('[HOMELINK-UNIT-001] builds a wa.me link with the message encoded', () => {
    expect(whatsappLink('919876543210', 'Hi, tell me when DevOps & Data open?')).toBe('https://wa.me/919876543210?text=Hi%2C%20tell%20me%20when%20DevOps%20%26%20Data%20open%3F');
  });

  test('[HOMELINK-UNIT-002] keeps only the digits of the number', () => {
    expect(whatsappLink('+91 98765-43210', 'Hi')).toBe('https://wa.me/919876543210?text=Hi');
  });

  test('[HOMELINK-UNIT-003] an empty or blank message gives a plain chat link', () => {
    expect(whatsappLink('919876543210', '   ')).toBe('https://wa.me/919876543210');
  });

  test('[HOMELINK-UNIT-004] no usable number gives null, so the button is hidden', () => {
    expect(whatsappLink('', 'Hi')).toBeNull();
    expect(whatsappLink(undefined, 'Hi')).toBeNull();
    expect(whatsappLink(null, 'Hi')).toBeNull();
    expect(whatsappLink('12-34', 'Hi')).toBeNull();
  });
});
