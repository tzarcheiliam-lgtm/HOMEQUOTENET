import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { fullSchema } from './helpers/full-migrations';
import { fakeSupabase } from './helpers/pglite-supabase';

/**
 * countMeetingsNeedingResult (lib/data/prospects.ts) against every real
 * migration (PGlite): the SQL must agree with needsResult() in
 * lib/calls/meeting-results.ts. The "Needs a result" list filter uses the same
 * whereNeedsResult() helper; it isn't run here because the fake client has no
 * embedded selects (the list joins contractor_prospects). "Now" is pinned (Date only).
 */
const h = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => h.client }));

const NOW = new Date('2026-12-21T20:00:00Z');
const HOUR = 3_600_000;
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();
const partner = {
  arthur: '00000000-0000-4000-8000-0000000a0001',
  nadav: '00000000-0000-4000-8000-0000000a0002',
};

let db: PGlite;
let data: typeof import('@/lib/data/prospects');

async function meeting(partnerId: string, status: string, scheduledAt: string, saleOutcome: string | null = null) {
  const { rows: [p] } = await db.query<{ id: string }>(
    `insert into public.contractor_prospects (company_name) values ('Pool Co') returning id`
  );
  await db.query(
    `insert into public.prospect_sales_appointments (prospect_id, partner_id, status, scheduled_at, sale_outcome)
     values ($1, $2, $3::public.sales_appointment_status, $4, $5)`,
    [p.id, partnerId, status, scheduledAt, saleOutcome]
  );
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = await fullSchema();
  h.client = fakeSupabase(db);
  data = await import('@/lib/data/prospects');

  for (const [uid, name] of [[partner.arthur, 'Arthur'], [partner.nadav, 'Nadav']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${name}@results.test`]);
    await db.query(
      `update public.profiles set role = 'caller', full_name = $2, is_active = true, account_status = 'active' where id = $1`,
      [uid, name]
    );
  }

  // Arthur: two past meetings nobody updated, one that just started (inside the grace hour),
  // one tomorrow, one past no-show and one past cancellation.
  await meeting(partner.arthur, 'scheduled', at(-3 * 24 * HOUR));
  await meeting(partner.arthur, 'confirmed', at(-2 * HOUR));
  await meeting(partner.arthur, 'scheduled', at(-30 * 60_000));
  await meeting(partner.arthur, 'scheduled', at(24 * HOUR));
  await meeting(partner.arthur, 'no_show', at(-5 * 24 * HOUR));
  await meeting(partner.arthur, 'cancelled', at(-6 * 24 * HOUR));
  // Nadav: one past meeting marked completed but no sale decision, one decided, one rescheduled into the past.
  await meeting(partner.nadav, 'completed', at(-4 * 24 * HOUR));
  await meeting(partner.nadav, 'completed', at(-8 * 24 * HOUR), 'sold');
  await meeting(partner.nadav, 'rescheduled', at(-10 * 24 * HOUR));
}, 180000);

afterAll(() => {
  vi.useRealTimers();
});

describe('countMeetingsNeedingResult', () => {
  it('counts a partner’s own past meetings still in an open status', async () => {
    expect(await data.countMeetingsNeedingResult({ id: partner.arthur, role: 'caller' })).toBe(2);
    // The completed one waits on an admin, not on Nadav.
    expect(await data.countMeetingsNeedingResult({ id: partner.nadav, role: 'setter' })).toBe(1);
  });

  it('counts every past meeting without a sale decision for an admin', async () => {
    // Arthur's 2 open + Nadav's completed-undecided + Nadav's rescheduled.
    expect(await data.countMeetingsNeedingResult({ id: 'admin', role: 'admin' })).toBe(4);
  });
});
