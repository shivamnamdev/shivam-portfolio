import { test, expect } from '@playwright/test';
import { introVideoEmbed } from '../../lib/homeVideo';

// Unit level: the home page intro video link (SCP-136). No network.
const EMBED = 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1';

test.describe('Home intro video @unit', () => {
  test('[HOMEVID-UNIT-001] the common YouTube link shapes become the embed URL', () => {
    for (const link of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=30s',
      '  dQw4w9WgXcQ  ',
    ]) expect(introVideoEmbed(link), link).toBe(EMBED);
  });

  test('[HOMEVID-UNIT-002] empty input means no video (no play button)', () => {
    expect(introVideoEmbed('')).toBeNull();
    expect(introVideoEmbed(undefined)).toBeNull();
    expect(introVideoEmbed(null)).toBeNull();
  });

  test('[HOMEVID-UNIT-003] other sites, bad ids, document ids and non-http links are refused', () => {
    for (const link of ['https://vimeo.com/123456', 'https://www.youtube.com/watch?v=short', 'doc-intro', 'javascript:alert(1)', 'https://evil.example/watch?v=dQw4w9WgXcQ']) {
      expect(introVideoEmbed(link), link).toBeNull();
    }
  });
});
