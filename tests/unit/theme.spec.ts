import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import config from '../../tailwind.config';

// Unit level: the dark textured theme (SCP-170, docs/architecture/dark-theme.md). Reads the colour settings and the files that use them. No browser, no network.
const read = (p: string) => readFileSync(join(__dirname, '../..', p), 'utf8');
const colors = (config.theme?.extend?.colors ?? {}) as Record<string, string | Record<string, string>>;
const amber = colors.amber as Record<string, string>;

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function files(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(join(__dirname, '../..', dir))) {
    const p = `${dir}/${f}`;
    if (statSync(join(__dirname, '../..', p)).isDirectory()) files(p, out); else if (/\.(tsx|ts|css)$/.test(f)) out.push(p);
  }
  return out;
}

test.describe('Dark textured theme @unit', () => {
  test('[THEME-UNIT-001] the page is charcoal and the accent is yellow', () => {
    expect(colors.black).toBe('#0d0f14');
    expect((colors.stone as Record<string, string>)[400]).toBe('#a3a9b5');
    expect(amber[500]).toBe('#f5c80f');
    expect(Object.keys(amber).sort()).toEqual(['100', '200', '300', '400', '50', '500', '600', '700', '800', '900', '950']);
  });

  test('[THEME-UNIT-002] text stays readable on the charcoal page and on yellow buttons', () => {
    expect(contrast('#ffffff', '#0d0f14')).toBeGreaterThan(15);
    expect(contrast('#a3a9b5', '#0d0f14')).toBeGreaterThan(4.5);   // stone-400, the muted text
    expect(contrast(amber[500], '#0d0f14')).toBeGreaterThan(7);    // yellow labels on the page
    expect(contrast('#0d0f14', amber[500])).toBeGreaterThan(7);    // dark text on a yellow button
    expect(contrast('#a3a9b5', '#171a21')).toBeGreaterThan(4.5);   // muted text on a card
  });

  test('[THEME-UNIT-003] the fonts come from the three variables the layout sets', () => {
    const fam = (config.theme?.extend?.fontFamily ?? {}) as Record<string, string[]>;
    const layout = read('app/layout.tsx');
    for (const [key, v] of [['sans', '--font-body'], ['display', '--font-display'], ['mono', '--font-mono']] as const) {
      expect(fam[key][0]).toBe(`var(${v})`);
      expect(layout).toContain(`variable: "${v}"`);
    }
    expect(layout).toMatch(/Poppins/); expect(layout).toMatch(/Bricolage_Grotesque/);
  });

  test('[THEME-UNIT-004] the texture sits behind the content and the spotlight is off for touch and "reduce motion"', () => {
    const css = read('app/globals.css');
    expect(css).toMatch(/\.site-texture\s*\{[^}]*position:\s*fixed[^}]*z-index:\s*-1/);
    expect(css).toMatch(/\.site-texture\s*\{[^}]*pointer-events:\s*none/);
    expect(css).toMatch(/@media \(pointer: coarse\), \(prefers-reduced-motion: reduce\) \{ \.site-spot \{ display: none; \} \}/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.hover-lift/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.steps-path/);
    const layout = read('app/layout.tsx');
    expect(layout).toContain('className="site-texture"'); expect(layout).toContain('<Spotlight />'); expect(layout).toMatch(/<body className="[^"]*\bbg-black\b/);
    const spot = read('components/Spotlight.tsx');
    expect(spot).toContain("(pointer: fine)"); expect(spot).toContain("(prefers-reduced-motion: reduce)");
  });

  test('[THEME-UNIT-005] no full-page wrapper paints a solid background over the texture', () => {
    const bad = files('app').concat(files('components')).filter((f) => f.endsWith('.tsx')).filter((f) => /className="[^"]*\bmin-h-screen\b[^"]*\bbg-(black|\[#[0-9a-f]{6}\])\b/i.test(read(f)) || /className="[^"]*\bbg-(black|\[#[0-9a-f]{6}\])\b[^"]*\bmin-h-screen\b/i.test(read(f)));
    // the body keeps bg-black on purpose: it is the colour behind the texture
    expect(bad.filter((f) => f !== 'app/layout.tsx')).toEqual([]);
  });

  test('[THEME-UNIT-006] the old orange amber is gone from the styles and screens (emails, payment window and PDFs keep their own)', () => {
    const offenders = files('app').concat(files('components')).filter((f) => !f.startsWith('app/api/')).filter((f) => /245,\s?158,\s?11|#f59e0b/i.test(read(f)));
    // charts and the Razorpay window have their own colour lists; they are named here so a new one is a decision, not an accident
    expect(offenders.sort()).toEqual(['components/ActiveCohorts.tsx', 'components/CoursePricing.tsx', 'components/GitGraphVisualizer.tsx', 'components/labs/RepoGraph.tsx', 'components/learning/ExamResultModal.tsx']);
  });

  test('[THEME-UNIT-007] the footer follows the dark theme', () => {
    const footer = read('components/Footer.tsx');
    expect(footer).not.toMatch(/bg-white|text-stone-900|border-stone-200/);
    expect(footer).toContain('bg-surface');
  });
});
