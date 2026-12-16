import { randomBytes } from 'node:crypto';
import { requireSeed } from './guards';
import { adminDb } from './db';

// A coupon that exists but is restricted to somebody else. Files mode has SHIVAMSPECIAL in data/coupons.ts; in database mode codes
// come from the `coupons` table, so the case makes its own row and removes it afterwards (SCP-156).
export async function withRestrictedCoupon(run: (code: string) => Promise<void>): Promise<void> {
  if (process.env.PORTAL_CATALOG !== 'database' || process.env.PORTAL_COUPONS !== 'database') return run('SHIVAMSPECIAL');
  requireSeed();
  const code = `QA-RESTRICTED-${randomBytes(6).toString('hex').toUpperCase()}`;
  const db = adminDb();
  const { error } = await db.from('coupons').insert({
    code, kind: 'selected', discount: { type: 'percentage', percent: 50 }, active: true, user_ids: ['user_qa_nobody'], created_by: 'qa-tests',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
  });
  if (error) throw new Error(`could not create the restricted coupon: ${error.message}`);
  try { await run(code); } finally { await db.from('coupons').delete().eq('code', code); }
}
