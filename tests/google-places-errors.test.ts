import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlacesSearchError, searchText } from '@/lib/prospecting/google-places';

vi.mock('server-only', () => ({}));

const answer = (response: Response) => vi.stubGlobal('fetch', vi.fn(async () => response));
const failure = async () => {
  const e = await searchText('roofers in Burbank, CA', async () => {}).catch((x: unknown) => x);
  expect(e).toBeInstanceOf(PlacesSearchError);
  return e as PlacesSearchError;
};

describe('Google Maps search errors', () => {
  beforeEach(() => vi.stubEnv('GOOGLE_PLACES_API_KEY', 'test'));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('never repeats Google\'s permission wording to the person, but keeps it as detail', async () => {
    answer(Response.json({ error: { message: 'The caller does not have permission' } }, { status: 403 }));
    const e = await failure();
    expect(e.message).toContain('Google Maps search is down');
    expect(e.message).toContain('Your HomeQuote account is fine');
    expect(e.message).not.toMatch(/permission/i);
    expect(e.detail).toBe('Google Places 403: The caller does not have permission');
  });

  it('says when it is a usage limit', async () => {
    answer(Response.json({ error: { message: 'Quota exceeded' } }, { status: 429 }));
    expect((await failure()).message).toContain('usage limit');
  });

  it('says when the daily limit is used up and when it resets', async () => {
    answer(Response.json({ error: { message: "Quota exceeded for quota metric 'SearchTextRequest' and limit 'SearchTextRequest per day'" } }, { status: 429 }));
    expect((await failure()).message).toContain('resets at midnight Pacific');
  });

  it('copes with an error page that is not JSON', async () => {
    answer(new Response('<html>Bad gateway</html>', { status: 502 }));
    const e = await failure();
    expect(e.message).toContain('having trouble right now');
    expect(e.detail).toBe('Google Places 502: no message');
  });

  it('still returns results when Google answers', async () => {
    answer(Response.json({ places: [{ id: 'p1', displayName: { text: 'Valley Roofing' } }] }));
    const seen: string[] = [];
    await searchText('roofers', async (page) => { seen.push(...page.map((b) => b.name)); });
    expect(seen).toEqual(['Valley Roofing']);
  });
});
