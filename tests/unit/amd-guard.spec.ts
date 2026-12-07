import { test, expect } from '@playwright/test';
import { hideAmd } from '../../lib/amdGuard';

// SCP-140: Monaco's AMD loader must not capture pyodide.js's bundled error-stack-parser.
function fakeWindow() {
  const define: any = () => {};
  define.amd = { jQuery: true };
  return { define } as any;
}

test.describe('amdGuard (SCP-140)', () => {
  test('[AMD-UNIT-001] hides define.amd while a script loads and puts it back', () => {
    const w = fakeWindow();
    const saved = w.define.amd;
    const restore = hideAmd(w);
    expect(w.define.amd).toBeUndefined();
    restore();
    expect(w.define.amd).toBe(saved);
  });

  test('[AMD-UNIT-002] restoring twice is harmless and does not overwrite a newer value', () => {
    const w = fakeWindow();
    const saved = w.define.amd;
    const restore = hideAmd(w);
    restore();
    w.define.amd = 'later';
    restore();
    expect(w.define.amd).toBe('later');
    expect(saved).toBeTruthy();
  });

  test('[AMD-UNIT-003] with no AMD loader on the page it does nothing', () => {
    const w: any = {};
    const restore = hideAmd(w);
    restore();
    expect(w.define).toBeUndefined();
  });
});
