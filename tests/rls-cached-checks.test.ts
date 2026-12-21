/**
 * Migration 0082: every RLS policy checks the user's role once per query
 * ((select is_admin()) …), not once per row. Runs every real migration in an
 * in-process Postgres (PGlite), then checks the rewritten policies and that
 * they still let the right people see the right rows.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { fullSchema } from './helpers/full-migrations';

const BARE = /(?<!SELECT )(?<![a-z_.])(public\.)?(is_admin|is_staff|is_call_agent|is_contractor_owner|auth_contractor_id|auth_role)\(\)|(?<!SELECT )auth\.uid\(\)/;

let db: PGlite;
const policies = async () =>
  (await db.query<{ tablename: string; policyname: string; qual: string | null; with_check: string | null }>(
    `select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' order by 1, 2`
  )).rows;

const admin = '00000000-0000-4000-8000-00000000a001';
const liam = '00000000-0000-4000-8000-00000000c001';
const nadav = '00000000-0000-4000-8000-00000000c002';

async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`begin; set local role authenticated; select set_config('app.uid', '${uid}', true);`);
  try { return await fn(); } finally { await db.exec('rollback'); }
}

beforeAll(async () => {
  db = await fullSchema({ supabaseGrants: true });
  for (const [id, role] of [[admin, 'admin'], [liam, 'caller'], [nadav, 'caller']]) {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${id}@rls.test`]);
    await db.query(`update public.profiles set role = $2, is_active = true, account_status = 'active' where id = $1`, [id, role]);
  }
  await db.query(
    `insert into public.contractor_prospects (company_name, assigned_to) values ('Liam Co', $1), ('Nadav Co', $2), ('Nobody Co', null)`,
    [liam, nadav]
  );
}, 120000);

afterAll(async () => { await db?.close(); });

describe('0082 RLS role checks run once per query', () => {
  it('leaves no bare role helper or auth.uid() call in any policy', async () => {
    const bare = (await policies()).filter((p) => BARE.test(p.qual ?? '') || BARE.test(p.with_check ?? ''));
    expect(bare.map((p) => `${p.tablename}.${p.policyname}`)).toEqual([]);
  });

  it('wraps the calls the prospects policy uses', async () => {
    const [p] = (await policies()).filter((x) => x.tablename === 'contractor_prospects' && x.policyname === 'prospects_select');
    expect(p.qual).toMatch(/SELECT (public\.)?is_admin\(\)/);
    expect(p.qual).toMatch(/SELECT auth\.uid\(\)/);
  });

  it('is safe to run again: a second run changes nothing', async () => {
    const before = await policies();
    await db.exec(readFileSync(new URL('../supabase/migrations/0082_rls_cache_role_checks.sql', import.meta.url), 'utf8'));
    expect(await policies()).toEqual(before);
  });

  it('still shows a caller only their own prospects, and an admin all of them', async () => {
    const names = async () =>
      (await db.query<{ company_name: string }>(`select company_name from public.contractor_prospects order by 1`)).rows.map((r) => r.company_name);
    expect(await as(liam, names)).toEqual(['Liam Co']);
    expect(await as(nadav, names)).toEqual(['Nadav Co']);
    expect(await as(admin, names)).toEqual(['Liam Co', 'Nadav Co', 'Nobody Co']);
  });

  it('still stops a caller from updating someone else’s prospect', async () => {
    const changed = await as(liam, async () =>
      (await db.query(`update public.contractor_prospects set notes = 'x' where company_name = 'Nadav Co' returning id`)).rows.length
    );
    expect(changed).toBe(0);
  });
});
