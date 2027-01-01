import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractLeadgenValues, fetchMetaLead, normalizeMetaValue, verifyMetaChallenge } from '@/lib/integrations/meta';

const fd = (name: string, ...values: string[]) => ({ name, values });

const instantForm = {
  leadgen_id: '444444444444444', page_id: 'page-1', form_id: 'form-9', form_name: 'Pool quote',
  created_time: '2026-10-01T10:00:00+0000', platform: 'ig',
  campaign_id: 'c1', campaign_name: 'Pool Masters LA', adset_id: 's1', adset_name: 'LA 35+', ad_id: 'a1', ad_name: 'Concept C',
  field_data: [
    fd('full_name', 'Jordan Rivera'), fd('phone_number', '+18185550142'), fd('email', 'jordan@example.com'),
    fd('city', 'Woodland Hills'), fd('zip_code', '91364'),
    fd('what_type_of_pool_project_do_you_need', 'New pool', 'Spa'),
    fd('when_do_you_want_to_start', 'Within 3 months'),
    fd('estimated_budget', '$80k-$120k'),
  ],
};

describe('Meta Instant Form field mapping', () => {
  it('maps contact fields, location, attribution and source identifiers', () => {
    expect(normalizeMetaValue(instantForm)).toMatchObject({
      full_name: 'Jordan Rivera', phone: '+18185550142', email: 'jordan@example.com', city: 'Woodland Hills', zip: '91364',
      campaign: 'Pool Masters LA', campaign_id: 'c1', ad_set: 'LA 35+', ad_set_id: 's1', ad: 'Concept C', ad_id: 'a1',
      form_id: 'form-9', page_id: 'page-1', external_lead_id: '444444444444444', source: 'meta', platform: 'instagram',
    });
  });
  it('maps custom pool-project, timeline and budget answers and keeps every answer verbatim', () => {
    const n = normalizeMetaValue(instantForm);
    expect(n.timeline).toBe('Within 3 months');
    expect(n.budget_range).toBe('$80k-$120k');
    expect(n.project_description).toBe('New pool, Spa');
    expect(n.answers).toEqual({
      what_type_of_pool_project_do_you_need: 'New pool, Spa',
      when_do_you_want_to_start: 'Within 3 months',
      estimated_budget: '$80k-$120k',
    });
  });
  it('builds a name from first/last, defaults the platform and tolerates a missing field_data', () => {
    const n = normalizeMetaValue({ leadgen_id: '1', field_data: [fd('first_name', 'Ana'), fd('last_name', 'Lee')] });
    expect(n.full_name).toBe('Ana Lee');
    expect(n.platform).toBe('facebook');
    expect(normalizeMetaValue({ leadgen_id: '2' }).answers).toBeNull();
  });
  it('maps a remodel form: street address, city, ZIP, project, timeline and budget', () => {
    const n = normalizeMetaValue({
      leadgen_id: '777', page_id: 'legacy-page', form_id: 'legacy-form',
      field_data: [
        fd('full_name', 'Sam Ortiz'), fd('phone_number', '+13105550199'), fd('email', 'sam@example.com'),
        fd('street_address', '1234 Burwood Ave'), fd('city', 'Los Angeles'), fd('zip_code', '90034'),
        fd('what_would_you_like_to_build?', 'ADU', 'Kitchen remodel'),
        fd('when_are_you_looking_to_start?', 'In 1-3 months'),
        fd('what_is_your_budget?', '$150k-$250k'),
        fd('do_you_own_the_property?', 'Yes'),
      ],
    });
    expect(n).toMatchObject({
      full_name: 'Sam Ortiz', phone: '+13105550199', email: 'sam@example.com',
      address: '1234 Burwood Ave', city: 'Los Angeles', zip: '90034',
      project_description: 'ADU, Kitchen remodel', timeline: 'In 1-3 months', budget_range: '$150k-$250k',
      page_id: 'legacy-page', form_id: 'legacy-form', external_lead_id: '777',
    });
    // Every custom answer is kept verbatim, including ones with no column of their own.
    expect(n.answers).toEqual({
      'what_would_you_like_to_build?': 'ADU, Kitchen remodel',
      'when_are_you_looking_to_start?': 'In 1-3 months',
      'what_is_your_budget?': '$150k-$250k',
      'do_you_own_the_property?': 'Yes',
    });
    expect(normalizeMetaValue({ field_data: [fd('when_are_you_looking_to_start?', 'asap'), fd('which_best_describes_your_project?', 'resurfacing')] }))
      .toMatchObject({ timeline: 'ASAP', project_description: 'Resurfacing' });
  });
  it('never drops a standard answer whose column another field already filled', () => {
    const n = normalizeMetaValue({
      leadgen_id: '778',
      field_data: [
        fd('email', 'home@example.com'), fd('work_email', 'office@example.com'),
        fd('street_address', '9 Main St'), fd('address', '9 Main St, Apt 2'),
        fd('phone_number', '+18185550100'), fd('mobile_number', '+18185550111'),
        fd('consent', 'I agree'),
      ],
    });
    expect(n).toMatchObject({ email: 'home@example.com', address: '9 Main St', phone: '+18185550100', consent_granted: true });
    expect(n.answers).toEqual({
      work_email: 'office@example.com', address: '9 Main St, Apt 2', mobile_number: '+18185550111', consent: 'I agree',
    });
  });
  // Question keys copied from Pool Masters' live forms (answers are made up).
  it('keeps the ownership answer out of the project and reads Meta option keys as words', () => {
    const n = normalizeMetaValue({
      leadgen_id: '779',
      field_data: [
        fd('full_name', 'Pat Kim'), fd('zip_code', '91364'),
        fd('which_best_describes_your_project?', 'tile_&_coping'),
        fd('when_are_you_looking_to_start?', '1-3_months'),
        fd('do_you_own_the_home_with_the_pool?', 'yes'),
      ],
    });
    expect(n).toMatchObject({ project_description: 'Tile & coping', timeline: '1-3 months', zip: '91364', budget_range: null });
    expect(n.answers).toEqual({
      'which_best_describes_your_project?': 'Tile & coping',
      'when_are_you_looking_to_start?': '1-3 months',
      'do_you_own_the_home_with_the_pool?': 'Yes',
    });
  });
  it('maps an "investment range" budget and a "city or ZIP" location question', () => {
    const n = normalizeMetaValue({
      leadgen_id: '780',
      field_data: [
        fd('what_are_you_planning?', 'full_backyard_(pool_+_landscape)'),
        fd('what_investment_range_are_you_planning_for?', '$50k-$80k'),
        fd('when_do_you_want_to_start?', 'within_3_months'),
        fd('do_you_own_the_home_where_the_project_is?', 'yes,_i_own_it'),
        fd('what_city_or_zip_code_is_the_project_in?', 'Encino 91316'),
      ],
    });
    expect(n).toMatchObject({
      project_description: 'Full backyard (pool + landscape)', budget_range: '$50k-$80k', timeline: 'Within 3 months',
      city: 'Encino', zip: '91316',
    });
    expect(n.answers?.['do_you_own_the_home_where_the_project_is?']).toBe('Yes, i own it');
    expect(n.answers?.['what_city_or_zip_code_is_the_project_in?']).toBe('Encino 91316');
    // A ZIP-only or city-only answer fills just that column; the standard fields win when both exist.
    expect(normalizeMetaValue({ field_data: [fd('what_city_or_zip_code_is_the_project_in?', '91316')] })).toMatchObject({ zip: '91316', city: null });
    expect(normalizeMetaValue({ field_data: [fd('what_city_or_zip_code_is_the_project_in?', 'Sherman Oaks, CA')] })).toMatchObject({ zip: null, city: 'Sherman Oaks' });
    expect(normalizeMetaValue({ field_data: [fd('city', 'Tarzana'), fd('what_city_or_zip_code_is_the_project_in?', 'Encino 91316')] })).toMatchObject({ city: 'Tarzana', zip: '91316' });
    // A city typed into the ZIP box.
    expect(normalizeMetaValue({ field_data: [fd('zip_code', 'Upland')] })).toMatchObject({ city: 'Upland', zip: null });
    expect(normalizeMetaValue({ field_data: [fd('zip_code', '91601-1636')] })).toMatchObject({ zip: '91601-1636' });
  });
  it('uses the Graph lead id when no leadgen_id is present', () => {
    expect(normalizeMetaValue({ id: '555', field_data: [] }).external_lead_id).toBe('555');
  });
});

describe('Meta webhook envelope', () => {
  it('extracts only leadgen changes and tags them with the Page id', () => {
    const body = { object: 'page', entry: [{ id: 'page-1', changes: [
      { field: 'leadgen', value: { leadgen_id: 'L1' } }, { field: 'feed', value: { post_id: 'x' } },
    ] }] };
    expect(extractLeadgenValues(body)).toEqual([{ page_id: 'page-1', leadgen_id: 'L1' }]);
  });
  it('verifies the subscription handshake only with the right token', () => {
    const q = (t: string) => new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '123' });
    expect(verifyMetaChallenge(q('secret'), 'secret')).toBe('123');
    expect(verifyMetaChallenge(q('nope'), 'secret')).toBeNull();
    expect(verifyMetaChallenge(q('secret'), null)).toBeNull();
  });
});

describe('failed lead retrieval', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sends the token in the Authorization header, never in the URL', async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'L1' }), { status: 200 }));
    vi.stubGlobal('fetch', send);
    expect(await fetchMetaLead('L1', 'tok_abc')).toEqual({ ok: true, lead: { id: 'L1' } });
    const [url, init] = send.mock.calls[0];
    expect(String(url)).not.toContain('tok_abc');
    expect(init.headers.Authorization).toBe('Bearer tok_abc');
  });
  it.each([
    [400, 'auth'], [401, 'auth'], [404, 'not_found'], [429, 'rate_limited'], [500, 'http'],
  ])('reports HTTP %i as %s instead of returning an empty lead', async (status, reason) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })));
    expect(await fetchMetaLead('L1', 'tok')).toMatchObject({ ok: false, reason });
  });
  it('reports network errors and a missing token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    expect(await fetchMetaLead('L1', 'tok')).toEqual({ ok: false, reason: 'network' });
    expect(await fetchMetaLead('L1', null)).toEqual({ ok: false, reason: 'missing_token' });
  });
});
