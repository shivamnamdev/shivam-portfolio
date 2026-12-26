import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// SCP-175: the Phase D redirect list (docs/architecture/site-url-phase-d-redirects.md) must name every top-level page of the academy,
// so a page added later cannot be forgotten when the root domain moves.
const doc = fs.readFileSync('docs/architecture/site-url-phase-d-redirects.md', 'utf8');
const block = doc.split('<!-- redirect-paths:start -->')[1]?.split('<!-- redirect-paths:end -->')[0] ?? '';
const listed = [...block.matchAll(/^- \/([a-z0-9-]+)$/gm)].map((m) => m[1]);

// top-level folders of app/ that are not pages the academy owns for visitors
const NOT_REDIRECTED = new Set(['api']);
// decided on purpose: the portfolio may keep its own About page (section 2 of the doc)
const DECIDED_BY_OWNER = new Set(['about']);

function pageFolders(): string[] {
  return fs.readdirSync('app', { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('(') && !d.name.startsWith('_') && !d.name.startsWith('['))
    .map((d) => d.name);
}

test.describe('phase D redirect list @unit', () => {
  test('[SITE-D-001] the list is read from the doc and has no duplicates', () => {
    expect(listed.length).toBeGreaterThan(10);
    expect(new Set(listed).size).toBe(listed.length);
  });

  test('[SITE-D-002] every top-level page folder of app/ is in the list, or named as decided or not redirected', () => {
    for (const dir of pageFolders()) {
      if (NOT_REDIRECTED.has(dir) || DECIDED_BY_OWNER.has(dir)) continue;
      expect(listed, `app/${dir} needs a redirect rule`).toContain(dir);
    }
  });

  test('[SITE-D-003] every listed path exists as a folder in app/ or in public/ (no rule for a page that is gone)', () => {
    for (const p of listed) {
      expect(fs.existsSync(path.join('app', p)) || fs.existsSync(path.join('public', p)), `/${p} exists`).toBe(true);
    }
  });

  test('[SITE-D-004] the code block in the doc uses the same list, sends no /api traffic and starts temporary', () => {
    const code = doc.split('const ACADEMY_PATHS = [')[1]?.split('];')[0] ?? '';
    const inCode = [...code.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(inCode.sort()).toEqual([...listed].sort());
    expect(listed).not.toContain('api');
    expect(doc).toContain('const PERMANENT = false;');
  });
});
