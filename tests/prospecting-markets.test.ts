import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MARKETS,
  MARKETS,
  countiesForMarkets,
  hoursAheadOfLA,
  marketFor,
  matchCounty,
  planQueries,
  qualify,
  resolveNiche,
  type SourcedBusiness,
} from '@/lib/prospecting/catalog';

const roofing = resolveNiche('roofing')!;
const biz = (over: Partial<SourcedBusiness>): SourcedBusiness => ({
  externalSource: 'google_places', externalId: 'x', name: 'Coastal Roofing', phone: '(619) 555-0142', website: null,
  address: null, city: 'San Diego', adminArea2: 'San Diego County', adminArea1: 'CA', zip: '92101',
  types: ['roofing_contractor'], primaryType: 'roofing_contractor', rating: null, reviewCount: null,
  businessStatus: 'OPERATIONAL', mapsUrl: null, ...over,
});

describe('markets', () => {
  it('has unique slugs and every county has cities to search', () => {
    const slugs = MARKETS.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const m of MARKETS) for (const c of m.counties) expect(c.areas.length).toBeGreaterThan(0);
    for (const s of DEFAULT_MARKETS) expect(slugs).toContain(s);
  });

  it('defaults to LA + Ventura, San Diego, Santa Barbara and Seattle, in that order', () => {
    expect(countiesForMarkets(undefined).map((c) => c.name)).toEqual([
      'Los Angeles', 'Ventura', 'San Diego', 'Santa Barbara', 'King', 'Snohomish', 'Pierce',
    ]);
    expect(countiesForMarkets(['nope'])).toEqual([]);
  });

  it('plans searches with the market’s own state', () => {
    const plan = planQueries(roofing, countiesForMarkets(['seattle']));
    expect(plan[0].text).toBe('roofing contractor in King County, WA');
    expect(plan.some((q) => q.place === 'Bellevue, WA')).toBe(true);
    expect(plan.every((q) => q.text.endsWith(', WA'))).toBe(true);
  });

  it('keeps a San Diego roofer only when San Diego is chosen', () => {
    expect(qualify(biz({}), roofing, countiesForMarkets(['la_ventura']))).toEqual({ ok: false, reason: 'outside_target_counties' });
    const r = qualify(biz({}), roofing, countiesForMarkets(['san_diego']));
    expect(r.ok && r.prospect).toMatchObject({ county: 'San Diego', state: 'CA' });
  });

  it('stores Seattle prospects as Washington', () => {
    const r = qualify(biz({ adminArea2: 'King County', adminArea1: 'WA', phone: '(206) 555-0142', city: 'Seattle' }), roofing, countiesForMarkets(['seattle']));
    expect(r.ok && r.prospect).toMatchObject({ county: 'King', state: 'WA' });
  });

  it('checks the state, so a same-named county elsewhere does not count', () => {
    const portland = countiesForMarkets(['portland']);
    expect(matchCounty('Washington County', 'OR', portland)?.state).toBe('OR');
    expect(matchCounty('Washington County', 'AR', portland)).toBeNull();
    expect(matchCounty('Orange County', 'FL', countiesForMarkets(['orange']))).toBeNull();
    expect(matchCounty('Orange County', 'CA', countiesForMarkets(['orange']))?.name).toBe('Orange');
  });

  it('finds the market a stored prospect is in', () => {
    expect(marketFor('Maricopa', 'AZ')?.slug).toBe('phoenix');
    expect(marketFor('Los Angeles', null)?.slug).toBe('la_ventura');
    expect(marketFor('Washington', 'OR')?.slug).toBe('portland');
    expect(marketFor(null, 'CA')).toBeNull();
  });

  it('works out how far ahead of LA a market is, daylight saving included', () => {
    const winter = new Date('2026-12-01T18:00:00Z');
    const summer = new Date('2026-07-01T18:00:00Z');
    expect(hoursAheadOfLA('America/Phoenix', winter)).toBe(1);
    expect(hoursAheadOfLA('America/Phoenix', summer)).toBe(0);
    expect(hoursAheadOfLA('America/Chicago', winter)).toBe(2);
    expect(hoursAheadOfLA('America/Denver', winter)).toBe(1);
    expect(hoursAheadOfLA('America/Los_Angeles', winter)).toBe(0);
  });
});
