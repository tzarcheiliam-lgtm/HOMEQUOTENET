import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { fullSchema } from './helpers/full-migrations';
import { fakeSupabase } from './helpers/pglite-supabase';
import type { SourcedBusiness } from '@/lib/prospecting/catalog';
import type { Profile } from '@/lib/types';

/**
 * runRefresh across two sources, end to end against every real migration
 * (PGlite): both sources are searched, a business listed on both is added once,
 * a source with no key is skipped, and the run row records what was used.
 */
vi.mock('server-only', () => ({}));

const biz = (over: Partial<SourcedBusiness>): SourcedBusiness => ({
  externalSource: 'google_places', externalId: 'g1', name: 'Valley Roofing', phone: '(818) 555-0142', website: 'https://valleyroofing.example',
  address: '1 Main, Burbank, CA', city: 'Burbank', adminArea2: 'Los Angeles County', zip: '91502', types: ['roofing_contractor'],
  primaryType: 'roofing_contractor', rating: 4.5, reviewCount: 10, businessStatus: 'OPERATIONAL', mapsUrl: null, ...over,
});

const h = vi.hoisted(() => ({ keys: { google: true, yelp: true }, googleCalls: 0, yelpCalls: 0, googleFailsFrom: Infinity, googleNew: null as null | Record<string, unknown> }));

vi.mock('@/lib/prospecting/google-places', () => ({
  PROVIDER_ID: 'google_places',
  PROVIDER_ENV: 'GOOGLE_PLACES_API_KEY',
  isConfigured: () => h.keys.google,
  searchText: async (_q: string, onPage: (r: SourcedBusiness[]) => Promise<boolean | void>) => {
    h.googleCalls += 1;
    if (h.googleCalls >= h.googleFailsFrom) throw Object.assign(new Error('Daily limit used up'), { detail: 'Google Places 429: quota' });
    await onPage(h.googleCalls === 1 ? [biz(h.googleNew ?? {})] : []);
    return 1;
  },
}));
vi.mock('@/lib/prospecting/yelp', () => ({
  PROVIDER_ID: 'yelp',
  PROVIDER_ENV: 'YELP_API_KEY',
  isConfigured: () => h.keys.yelp,
  searchBusinesses: async (_q: unknown, onPage: (r: SourcedBusiness[]) => Promise<boolean | void>) => {
    h.yelpCalls += 1;
    await onPage(
      h.yelpCalls === 1
        ? [
            // Same business as Google's, seen on Yelp: must be added once.
            biz({ externalSource: 'yelp', externalId: 'y1', website: null, adminArea2: null, phone: '+18185550142' }),
            biz({ externalSource: 'yelp', externalId: 'y2', name: 'Pasadena Roof Pros', phone: '+16265550177', website: null, adminArea2: null, city: 'Pasadena', zip: '91101' }),
          ]
        : []
    );
    return 1;
  },
}));

const id = { admin: '00000000-0000-4000-8000-0000000000a1', caller: '00000000-0000-4000-8000-00000000ca11' };
let db: PGlite;
let run: typeof import('@/lib/prospecting/run');

async function refresh(sources?: string[], markets?: string[], budgetMs?: number) {
  const events: Record<string, unknown>[] = [];
  const me = { id: id.admin, role: 'admin' } as unknown as Profile;
  await run.runRefresh(fakeSupabase(db) as never, me, { nicheSlug: 'roofing', callerIds: [id.caller], perCaller: 10, sources, markets, budgetMs }, (e) => {
    events.push(e);
  });
  return events;
}

beforeAll(async () => {
  db = await fullSchema();
  run = await import('@/lib/prospecting/run');
  for (const [uid, role, name] of [[id.admin, 'admin', 'Owner'], [id.caller, 'caller', 'Liam Caller']]) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${role}@run.test`]);
    await db.query(`update public.profiles set role = $2, full_name = $3, is_active = true, account_status = 'active' where id = $1`, [uid, role, name]);
  }
}, 180000);

afterAll(async () => {
  await db.close();
});

describe('runRefresh with several sources', () => {
  it('searches both, adds a business listed on both once, and records the sources', async () => {
    const events = await refresh();
    const done = events.find((e) => e.type === 'done') as { added: number; duplicates: number } | undefined;
    expect(done).toMatchObject({ added: 2, duplicates: 1 });
    expect(events.some((e) => e.type === 'progress' && String(e.message).includes('Yelp'))).toBe(true);
    const { rows } = await db.query<{ external_source: string; count: string }>(
      `select external_source, count(*)::text as count from public.contractor_prospects group by 1 order by 1`
    );
    expect(rows).toEqual([{ external_source: 'google_places', count: '1' }, { external_source: 'yelp', count: '1' }]);
    const { rows: runs } = await db.query<{ provider: string; status: string }>(`select provider, status from public.prospect_refresh_runs`);
    expect(runs[0]).toMatchObject({ provider: 'google_places,yelp', status: 'completed' });
  });

  it('skips a source without a key, and says so when none is connected', async () => {
    h.keys.google = false;
    h.keys.yelp = false;
    const events = await refresh();
    expect(events.at(-1)).toMatchObject({ type: 'not_configured', envVar: 'GOOGLE_PLACES_API_KEY or YELP_API_KEY' });
    h.keys.yelp = true;
    h.yelpCalls = 1; // already used its one page
    const after = await refresh(['google_places', 'yelp']);
    expect(after.find((e) => e.type === 'done')).toMatchObject({ added: 0 });
    expect(after.some((e) => e.type === 'progress' && String(e.message).includes('Google Maps'))).toBe(false);
  });

  it('searches only the chosen markets and records them on the run', async () => {
    h.keys.google = true;
    h.googleCalls = 0; // Google hands back the Burbank (LA) roofer again
    const events = await refresh(['google_places'], ['seattle']);
    // Burbank is not in the Seattle area: nothing added, and the progress names Washington counties.
    expect(events.find((e) => e.type === 'done')).toMatchObject({ added: 0 });
    expect(events.some((e) => e.type === 'progress' && String(e.message).includes('King County, WA'))).toBe(true);
    const { rows } = await db.query<{ counties: string[] }>(`select counties from public.prospect_refresh_runs order by started_at desc limit 1`);
    expect(rows[0].counties).toEqual(['King, WA', 'Snohomish, WA', 'Pierce, WA']);
  });

  it('skips a called-through county after a few empty searches instead of searching every city', async () => {
    h.keys.google = true;
    h.googleCalls = 1; // every search from here on finds nothing new
    const events = await refresh(['google_places']);
    const counties = run.DRY_LIMIT; // per county before it is skipped
    // 7 counties in the default markets: at most DRY_LIMIT searches each, not the ~170 planned.
    expect(h.googleCalls - 1).toBeLessThanOrEqual(7 * counties);
    expect(events.some((e) => e.type === 'progress' && String(e.message).includes('Los Angeles County is mostly in your list already'))).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: 'done' });
  });

  it('stops at the time limit and still finishes the run', async () => {
    h.googleCalls = 0;
    const events = await refresh(['google_places'], undefined, 0);
    expect(h.googleCalls).toBe(0);
    expect(events.some((e) => e.type === 'progress' && String(e.message).startsWith('Time limit reached'))).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: 'done', added: 0 });
  });

  it('keeps what a lone source found before its limit was reached', async () => {
    h.googleCalls = 0;
    h.googleFailsFrom = 2;
    h.googleNew = { externalId: 'g9', name: 'Glendale Roof Co', phone: '(818) 555-0199', website: null };
    const events = await refresh(['google_places']);
    expect(events.at(-1)).toMatchObject({ type: 'done', added: 1, stopped: 'Daily limit used up' });
    const { rows } = await db.query(`select status, added_count, error from public.prospect_refresh_runs order by started_at desc limit 1`);
    expect(rows[0]).toMatchObject({ status: 'completed', added_count: 1, error: 'Stopped early: Google Places 429: quota' });
  });

  it('still fails when the source is refused before finding anything', async () => {
    h.googleCalls = 0;
    h.googleFailsFrom = 1;
    const events = await refresh(['google_places']);
    expect(events.at(-1)).toMatchObject({ type: 'error', message: 'Daily limit used up' });
    const { rows } = await db.query(`select status, error from public.prospect_refresh_runs order by started_at desc limit 1`);
    expect(rows[0]).toMatchObject({ status: 'failed', error: 'Google Places 429: quota' });
  });
});
