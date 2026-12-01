/* eslint-disable @typescript-eslint/no-explicit-any -- rows come from the untyped Supabase client */
import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fullSchema } from './helpers/full-migrations';
import { fakeSupabase } from './helpers/pglite-supabase';

/**
 * The calls list's bulk bar (bulkProspects in lib/actions/prospects.ts) on the
 * real migrations in PGlite, run as the admin under RLS: assign, archive
 * "everything matching" a caller + the Outside-focus niche filter, restore,
 * and delete that refuses anything with a call logged.
 */
let db: PGlite;
const id = { admin: randomUUID(), arthur: randomUUID(), gabriel: randomUUID() };
let lock: Promise<unknown> = Promise.resolve();
function runAs(uid: string | null, sql: string, params?: unknown[]) {
  const p = lock.then(async () => {
    if (uid) await db.exec(`set role authenticated; select set_config('app.uid','${uid}', false)`);
    try { return await db.query(sql, params); } finally { if (uid) await db.exec(`reset role; select set_config('app.uid','', false)`); }
  });
  lock = p.catch(() => undefined);
  return p;
}

const m = vi.hoisted(() => ({ profile: null as any }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireRole: async () => m.profile, requireCallWorkspace: async () => m.profile }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeSupabase({ query: (s: string, p?: unknown[]) => runAs(m.profile.id, s, p) } as any) }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeSupabase({ query: (s: string, p?: unknown[]) => runAs(null, s, p) } as any) }));
vi.mock('@/lib/notifications/outbox', () => ({ flushNotificationsSoon: vi.fn() }));
vi.mock('@/lib/sms/reminders', () => ({ runTextRemindersSoon: vi.fn() }));
vi.mock('@/lib/calendar/sync.server', () => ({ flushCalendarSyncSoon: vi.fn() }));

import { bulkProspects } from '@/lib/actions/prospects';
import { listProspects } from '@/lib/data/prospects';

const fd = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const rows = async (sql: string, p?: unknown[]) => (await db.query<any>(sql, p)).rows;
const p: Record<string, string> = {};

beforeAll(async () => {
  db = await fullSchema({ supabaseGrants: true });
  for (const [uid, role, name] of [[id.admin, 'admin', 'Owner'], [id.arthur, 'caller', 'Arthur A'], [id.gabriel, 'setter', 'Gabriel G']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${name.split(' ')[0].toLowerCase()}@bulk.test`]);
    await db.query(`update public.profiles set role = $2, full_name = $3, is_active = true, account_status = 'active' where id = $1`, [uid, role, name]);
  }
  m.profile = { id: id.admin, role: 'admin', full_name: 'Owner' };
  const add = async (key: string, niche: string | null, phone: string, extra = '') => {
    const { rows: [r] } = await db.query<{ id: string }>(
      `insert into public.contractor_prospects (company_name, phone, niche, assigned_to${extra ? ', call_attempt_count' : ''})
       values ($1, $2, $3, $4${extra ? ', 3' : ''}) returning id`,
      [key, phone, niche, id.arthur]
    );
    p[key] = r.id;
  };
  await add('Pool One', 'Pool Contractors', '(818) 555-0101');
  await add('Roof One', 'Roofing Contractors', '(818) 555-0102');
  await add('ADU One', 'ADU Builders', '(818) 555-0103');
  await add('GC Fresh', 'General Contractors', '(818) 555-0104');
  await add('GC Called', 'General Contractors', '(818) 555-0105', 'called');
  await add('Kitchen Co', 'Kitchen & Bathroom Remodeling Contractors', '(818) 555-0106');
  await add('Old Import', null, '(818) 555-0107');
}, 180000);

afterAll(async () => {
  await db.close();
});

describe('bulk actions on the calls list', () => {
  it('archives every non-focus prospect on Arthur’s list in one go, keeping pool, roof, ADU and unknown niches', async () => {
    const r = await bulkProspects(undefined, fd({ bulk_action: 'archive', scope: 'matching', view: 'all', caller: id.arthur, niche: '__outside_focus' }));
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toMatch(/^3 prospects archived/);
    const archived = (await rows(`select company_name from public.contractor_prospects where archived_at is not null order by 1`)).map((x) => x.company_name);
    expect(archived).toEqual(['GC Called', 'GC Fresh', 'Kitchen Co']);
  });

  it('shows archived prospects only in the Archived view', async () => {
    const me = m.profile;
    const live = await listProspects({ view: 'all' }, me, []);
    expect(live.rows.map((x) => x.company_name).sort()).toEqual(['ADU One', 'Old Import', 'Pool One', 'Roof One']);
    const arch = await listProspects({ view: 'archived' }, me, []);
    expect(arch.rows.map((x) => x.company_name).sort()).toEqual(['GC Called', 'GC Fresh', 'Kitchen Co']);
  });

  it('restores from the Archived view', async () => {
    const r = await bulkProspects(undefined, fd({ bulk_action: 'restore', ids: [p['Kitchen Co']] }));
    expect(r).toMatchObject({ ok: true, message: '1 prospect restored.' });
  });

  it('deletes only never-called prospects and says what it kept', async () => {
    const r = await bulkProspects(undefined, fd({ bulk_action: 'delete', ids: [p['GC Fresh'], p['GC Called']] }));
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/^1 prospect deleted\. 1 prospect kept because they have calls/);
    const left = (await rows(`select company_name from public.contractor_prospects where company_name like 'GC%'`)).map((x) => x.company_name);
    expect(left).toEqual(['GC Called']);
  });

  it('assigns and unassigns the selected rows', async () => {
    let r = await bulkProspects(undefined, fd({ bulk_action: 'assign', assignee: id.gabriel, ids: [p['Pool One'], p['Roof One']] }));
    expect(r).toMatchObject({ ok: true, message: '2 prospects assigned to Gabriel.' });
    const held = await rows(`select count(*)::int as n from public.contractor_prospects where assigned_to = $1`, [id.gabriel]);
    expect(held[0].n).toBe(2);
    r = await bulkProspects(undefined, fd({ bulk_action: 'unassign', ids: [p['Pool One']] }));
    expect(r).toMatchObject({ ok: true, message: '1 prospect unassigned.' });
  });

  it('refuses a missing action, no selection and a non-assignable person', async () => {
    expect((await bulkProspects(undefined, fd({ ids: [p['Pool One']] }))).ok).toBe(false);
    expect((await bulkProspects(undefined, fd({ bulk_action: 'archive' }))).message).toBe('Nothing selected.');
    expect((await bulkProspects(undefined, fd({ bulk_action: 'assign', assignee: randomUUID(), ids: [p['Pool One']] }))).ok).toBe(false);
  });

  it('writes an audit row per bulk action', async () => {
    const a = await rows(`select action from public.audit_logs where action like 'prospect.bulk_%' order by created_at`);
    expect(a.map((x) => x.action)).toEqual(expect.arrayContaining(['prospect.bulk_archive', 'prospect.bulk_restore', 'prospect.bulk_delete', 'prospect.bulk_assign']));
  });
});
