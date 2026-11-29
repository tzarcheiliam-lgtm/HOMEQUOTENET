import { describe, expect, it, vi } from 'vitest';
import { NICHES, countyForZip, planQueries, qualify, resolveNiche } from '@/lib/prospecting/catalog';
import { PROSPECT_SOURCES, configuredSources } from '@/lib/prospecting/sources';
import { CSLB_CLASSES, convertCslb, findColumns, isActiveStatus, parseClasses, toCsv } from '@/lib/prospecting/cslb';
import { parseCsv } from '@/lib/calls/csv';

vi.mock('server-only', () => ({}));

describe('niches', () => {
  it('offers the new home-service niches with unique slugs and real queries', async () => {
    const slugs = NICHES.map((n) => n.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of ['adu', 'solar', 'flooring', 'windows_doors', 'concrete', 'deck_patio']) expect(slugs).toContain(s);
    for (const n of NICHES) expect(n.queries.length).toBeGreaterThan(0);
  });
  it('maps every CSLB trade to a real niche', () => {
    for (const slug of Object.keys(CSLB_CLASSES)) expect(resolveNiche(slug)).not.toBeNull();
  });
});

describe('countyForZip', () => {
  it('places LA and Ventura ZIPs and carves out neighbours', () => {
    expect(countyForZip('91101')).toBe('Los Angeles'); // Pasadena
    expect(countyForZip('91367')).toBe('Los Angeles'); // Woodland Hills
    expect(countyForZip('93534')).toBe('Los Angeles'); // Lancaster
    expect(countyForZip('93003')).toBe('Ventura');
    expect(countyForZip('91360')).toBe('Ventura'); // Thousand Oaks
    expect(countyForZip('90630')).toBeNull(); // Cypress, Orange County
    expect(countyForZip('91761')).toBeNull(); // Ontario, San Bernardino County
    expect(countyForZip('92101')).toBeNull(); // San Diego
    expect(countyForZip('91101-1234')).toBe('Los Angeles');
    expect(countyForZip(null)).toBeNull();
    expect(countyForZip('abc')).toBeNull();
  });
});

describe('planQueries carries the pieces other sources need', () => {
  it('gives each query a term and a place as well as the full text', () => {
    const roofing = resolveNiche('roofing')!;
    for (const q of planQueries(roofing)) {
      expect(q.term).toBeTruthy();
      expect(q.place).toMatch(/CA$/);
      expect(q.text).toContain(q.term);
    }
  });
});

describe('Yelp results', () => {
  const yelp = { id: 'abc', name: 'Valley Roofing', url: 'https://www.yelp.com/biz/valley-roofing?adjust_creative=x', phone: '+18185550142', rating: 4.5, review_count: 80, is_closed: false, categories: [{ alias: 'roofing', title: 'Roofing' }, { alias: 'contractors', title: 'Contractors' }], location: { address1: '1 Main', city: 'Burbank', zip_code: '91502', state: 'CA', display_address: ['1 Main', 'Burbank, CA 91502'] } };

  it('maps to a listing and qualifies by ZIP when Yelp gives no county', async () => {
    const { toSourced } = await import('@/lib/prospecting/yelp');
    const b = toSourced(yelp);
    expect(b).toMatchObject({ externalSource: 'yelp', externalId: 'abc', adminArea2: null, website: null, businessStatus: 'OPERATIONAL', mapsUrl: 'https://www.yelp.com/biz/valley-roofing' });
    const r = qualify(b, resolveNiche('roofing')!);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.prospect).toMatchObject({ county: 'Los Angeles', phone_e164: '+18185550142', external_source: 'yelp', niche: 'Roofing Contractors' });
  });

  it('rejects a closed business, another county and another trade', async () => {
    const { toSourced } = await import('@/lib/prospecting/yelp');
    const roofing = resolveNiche('roofing')!;
    expect(qualify(toSourced({ ...yelp, is_closed: true }), roofing)).toEqual({ ok: false, reason: 'closed' });
    expect(qualify(toSourced({ ...yelp, location: { ...yelp.location, zip_code: '92101' } }), roofing)).toEqual({ ok: false, reason: 'outside_target_counties' });
    expect(qualify(toSourced({ ...yelp, name: 'Taco Place', categories: [{ alias: 'mexican', title: 'Mexican' }] }), roofing)).toEqual({ ok: false, reason: 'niche_mismatch' });
  });

  it('still trusts Google’s own county over the ZIP', () => {
    const roofing = resolveNiche('roofing')!;
    const google = { externalSource: 'google_places', externalId: 'g1', name: 'Roof Co', phone: '(818) 555-0142', website: null, address: null, city: 'Cypress', adminArea2: 'Orange County', zip: '91101', types: ['roofing_contractor'], primaryType: null, rating: null, reviewCount: null, businessStatus: 'OPERATIONAL', mapsUrl: null };
    expect(qualify(google, roofing)).toEqual({ ok: false, reason: 'outside_target_counties' });
  });
});

describe('sources', () => {
  it('turns a source on only when its key is set', () => {
    expect(configuredSources({}).map((s) => s.id)).toEqual([]);
    expect(configuredSources({ YELP_API_KEY: ' k ' }).map((s) => s.id)).toEqual(['yelp']);
    expect(configuredSources({ GOOGLE_PLACES_API_KEY: 'a', YELP_API_KEY: 'b' }).map((s) => s.id)).toEqual(PROSPECT_SOURCES.map((s) => s.id));
  });
});

describe('CSLB license list', () => {
  // Header and value formats copied from the real License Master download (columns trimmed to the ones that matter).
  const csv = [
    'LicenseNo,LastUpdate,BusinessName,BUS-NAME-2,FullBusinessName,MailingAddress,City,State,County,ZIPCode,country,BusinessPhone,BusinessType,PrimaryStatus,SecondaryStatus,Classifications(s)',
    '1001,11/25/2026,"Sunny Roofing, Inc.",,,12 Main,Pasadena,CA,Los Angeles,91101,,(626) 555 0142,Corporation,CLEAR,,C39| B',
    '1002,11/25/2026,Cheap Plumbing,,,5 Oak,Ventura,CA,Ventura,93003,,(805) 555 0188,Sole Owner,CLEAR,,C36',
    '1003,11/25/2026,Orange Roofers,,,9 Elm,Cypress,CA,Orange,90630,,(714) 555 0142,Corporation,CLEAR,,C39',
    '1004,11/25/2026,Old Roofing Co,,,1 Elm,Burbank,CA,Los Angeles,91502,,(818) 555 0111,Corporation,Contr Bond Susp,,C39',
    '1005,11/25/2026,No Phone Roofing,,,1 Elm,Burbank,CA,Los Angeles,91502,,,Corporation,CLEAR,,C39',
    '1006,11/25/2026,Valley Roof,,,3 Elm,Camarillo,CA,Ventura,930108015,,(805) 555 0199,Sole Owner,CLEAR,,C-39',
  ].join('\n');
  const records = parseCsv(csv);

  it('keeps active, phoned, in-county licenses for the trade and says why it dropped the rest', () => {
    const r = convertCslb(records, { niche: 'roofing' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows.map((x) => x.company_name)).toEqual(['Sunny Roofing, Inc.', 'Valley Roof']);
    expect(r.rows[0]).toMatchObject({ county: 'Los Angeles', city: 'Pasadena', niche: 'Roofing Contractors', category: 'C39 B', notes: 'CSLB license #1001' });
    expect(r.summary).toMatchObject({ rows: 6, wrongTrade: 1, inactive: 1, noPhone: 1, outsideTarget: 1, kept: 2 });
  });

  it('can cut one county', () => {
    const r = convertCslb(records, { niche: 'roofing', counties: ['Ventura'] });
    expect(r.ok && r.rows.map((x) => x.company_name)).toEqual(['Valley Roof']);
  });

  it('writes CSV that the importer reads back, quoting commas', () => {
    const r = convertCslb(records, { niche: 'roofing' });
    if (!r.ok) throw new Error('expected ok');
    const back = parseCsv(toCsv(r.rows));
    expect(back[0]).toMatchObject({ company_name: 'Sunny Roofing, Inc.', phone: '(626) 555 0142', niche: 'Roofing Contractors' });
  });

  it('explains a file that is not the license master', () => {
    const r = convertCslb(parseCsv('foo,bar\n1,2'), { niche: 'roofing' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/does not look like the CSLB/);
    expect(findColumns(['x']).ok).toBe(false);
    expect(convertCslb(records, { niche: 'nope' }).ok).toBe(false);
  });

  it('parses classification codes and statuses', () => {
    expect(parseClasses('A| B| C-10|c20')).toEqual(['A', 'B', 'C10', 'C20']);
    expect(isActiveStatus('CLEAR')).toBe(true);
    expect(isActiveStatus('Expired')).toBe(false);
    for (const s of ['Contr Bond Susp', 'Work Comp Susp', 'SOS Suspension', 'Susp - No Qualifier']) expect(isActiveStatus(s)).toBe(false);
    expect(isActiveStatus(null)).toBe(true);
  });
});
