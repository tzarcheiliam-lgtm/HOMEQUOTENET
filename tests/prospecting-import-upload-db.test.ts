import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { fullSchema } from './helpers/full-migrations';
import { fakeSupabase } from './helpers/pglite-supabase';

/** "Import list" (CSV upload) end to end against every real migration (PGlite). */
vi.mock('server-only', () => ({}));

const id = {
  admin: '00000000-0000-4000-8000-0000000000a1',
  liam: '00000000-0000-4000-8000-00000000ca11',
  nadav: '00000000-0000-4000-8000-00000000ca12',
};
let db: PGlite;
let mod: typeof import('@/lib/prospecting/import-upload');
const admin = { id: id.admin, role: 'admin' } as never;
const header = 'company_name,phone,city,county,state,category,niche,notes\n';
const line = (n: number, extra = '') => `Roofer ${n} Inc,(818) 555-${String(1000 + n)},Burbank,Los Angeles,CA,roofing,Roofing Contractors,${extra}\n`;
const sb = () => fakeSupabase(db) as never;

beforeAll(async () => {
  db = await fullSchema();
  mod = await import('@/lib/prospecting/import-upload');
  for (const [uid, role, name] of [[id.admin, 'admin', 'Owner'], [id.liam, 'caller', 'Liam Caller'], [id.nadav, 'caller', 'Nadav Caller']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${name}@imp.test`]);
    await db.query(`update public.profiles set role = $2, full_name = $3, is_active = true, account_status = 'active' where id = $1`, [uid, role, name]);
  }
}, 180000);

afterAll(async () => {
  await db.close();
});

describe('runUploadImport', () => {
  it('refuses a non-admin', async () => {
    await expect(
      mod.runUploadImport(sb(), { id: id.liam, role: 'caller' } as never, { csvText: header + line(1), fileName: 'a.csv', callerIds: [id.liam], perCaller: 5 })
    ).rejects.toThrow('Admin only');
  });

  it('rejects a file with no company_name column, and an empty file', async () => {
    await expect(
      mod.runUploadImport(sb(), admin, { csvText: 'name,phone\nA,8185551111\n', fileName: 'x.csv', callerIds: [id.liam], perCaller: 5 })
    ).rejects.toThrow(/company_name/);
    await expect(
      mod.runUploadImport(sb(), admin, { csvText: '', fileName: 'x.csv', callerIds: [id.liam], perCaller: 5 })
    ).rejects.toThrow(/no rows/);
  });

  it('rejects a caller who is not an active assignee', async () => {
    await expect(
      mod.runUploadImport(sb(), admin, { csvText: header + line(1), fileName: 'a.csv', callerIds: ['00000000-0000-4000-8000-000000000999'], perCaller: 5 })
    ).rejects.toThrow(/no longer active/);
  });

  it('splits between two callers, skips duplicates / no-phone, counts leftovers', async () => {
    // History: one company already in the table by phone.
    await db.query(`insert into public.contractor_prospects (company_name, phone, city) values ('Old Co', '(818) 555-1001', 'Glendale')`);
    const csv =
      header +
      line(1) + // phone matches history -> skipped
      line(2) +
      line(3) +
      line(4) +
      line(5) +
      line(6) +
      line(2) + // in-file duplicate
      'No Phone Co,,Burbank,Los Angeles,CA,roofing,Roofing Contractors,\n' +
      'Bad Phone Co,12345,Pasadena,Los Angeles,CA,roofing,Roofing Contractors,\n';
    const r = await mod.runUploadImport(sb(), admin, { csvText: csv, fileName: 'list.csv', callerIds: [id.liam, id.nadav], perCaller: 2 });
    expect(r).toMatchObject({ added: 4, duplicatesInFile: 1, duplicatesInHistory: 1, noPhone: 2, leftOver: 1 });
    expect(r.batch).toMatch(/^upload-roofing-contractors-\d{4}-\d{2}-\d{2}$/);
    expect(r.perCaller).toEqual([{ callerId: id.liam, added: 2 }, { callerId: id.nadav, added: 2 }]);

    const { rows } = await db.query<{ assigned_to: string; n: string; company_name: string }>(
      `select assigned_to, count(*)::text n, min(company_name) company_name from public.contractor_prospects where source = 'import' group by assigned_to`
    );
    expect(rows.map((x) => x.n)).toEqual(['2', '2']);
    const { rows: dupes } = await db.query(`select phone_e164 from public.contractor_prospects where phone_e164 is not null group by 1 having count(*) > 1`);
    expect(dupes).toHaveLength(0);
    const { rows: one } = await db.query<Record<string, unknown>>(
      `select niche, county, city, category, source, import_batch, assigned_by, created_by from public.contractor_prospects where company_name = 'Roofer 2 Inc'`
    );
    expect(one[0]).toMatchObject({ niche: 'Roofing Contractors', county: 'Los Angeles', city: 'Burbank', category: 'roofing', source: 'import', assigned_by: id.admin, created_by: id.admin });
    const { rows: audit } = await db.query(`select 1 from public.audit_logs where action = 'prospect.import_upload'`);
    expect(audit).toHaveLength(1);

    // Importing the same file again picks up the leftover only.
    const again = await mod.runUploadImport(sb(), admin, { csvText: csv, fileName: 'list.csv', callerIds: [id.liam, id.nadav], perCaller: 2 });
    expect(again).toMatchObject({ added: 1, leftOver: 0, duplicatesInHistory: 5 });
  });
});
