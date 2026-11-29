import 'server-only';
import type { PlannedQuery, SourcedBusiness } from './catalog';

/**
 * Yelp Fusion — Business Search.
 *
 * A second real source next to Google Maps. Yelp returns the name, phone,
 * address, category tags, rating and open/closed flag; it does not return the
 * business's own website, and it does not name the county, so the runner
 * places a result by its ZIP (see countyForZip in catalog.ts).
 *
 * Setup: create an app at https://www.yelp.com/developers and set YELP_API_KEY
 * (server-side only). One request returns up to 50 businesses; Yelp serves at
 * most the first 1000 results of any search.
 */

const ENDPOINT = 'https://api.yelp.com/v3/businesses/search';
export const PROVIDER_ID = 'yelp';
export const PROVIDER_ENV = 'YELP_API_KEY';
const PAGE_SIZE = 50;

export function isConfigured(): boolean {
  return !!process.env[PROVIDER_ENV]?.trim();
}

interface YelpBusiness {
  id: string;
  name?: string;
  url?: string;
  phone?: string;
  display_phone?: string;
  is_closed?: boolean;
  rating?: number;
  review_count?: number;
  categories?: { alias?: string; title?: string }[];
  location?: { address1?: string | null; city?: string | null; zip_code?: string | null; state?: string | null; display_address?: string[] };
}
interface YelpResponse {
  businesses?: YelpBusiness[];
  total?: number;
  error?: { code?: string; description?: string };
}

export function toSourced(b: YelpBusiness): SourcedBusiness {
  const aliases = (b.categories ?? []).map((c) => c.alias).filter((a): a is string => !!a);
  const titles = (b.categories ?? []).map((c) => c.title).filter((t): t is string => !!t);
  return {
    externalSource: PROVIDER_ID,
    externalId: b.id,
    name: b.name ?? '',
    // Yelp sends "+13105551234"; display_phone is the fallback.
    phone: b.phone || b.display_phone || null,
    website: null,
    address: b.location?.display_address?.join(', ') ?? b.location?.address1 ?? null,
    city: b.location?.city ?? null,
    adminArea2: null,
    zip: b.location?.zip_code ?? null,
    // Titles ("Roofing", "Contractors") read better than aliases when judging the niche.
    types: [...aliases, ...titles],
    primaryType: titles[0] ?? null,
    rating: typeof b.rating === 'number' ? b.rating : null,
    reviewCount: typeof b.review_count === 'number' ? b.review_count : null,
    businessStatus: b.is_closed ? 'CLOSED_PERMANENTLY' : 'OPERATIONAL',
    mapsUrl: b.url ? b.url.split('?')[0] : null,
  };
}

/**
 * Runs one planned query (term + place) through up to `maxPages` pages of 50.
 * `onPage` receives each page as it lands and may return true to stop early.
 */
export async function searchBusinesses(
  q: Pick<PlannedQuery, 'term' | 'place'>,
  onPage: (results: SourcedBusiness[]) => Promise<boolean | void>,
  opts: { maxPages?: number; signal?: AbortSignal } = {}
): Promise<number> {
  const key = process.env[PROVIDER_ENV]?.trim();
  if (!key) throw new Error(`${PROVIDER_ENV} is not configured`);

  const maxPages = opts.maxPages ?? 2;
  let requests = 0;
  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      term: q.term,
      location: q.place,
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
      sort_by: 'review_count',
    });
    const res = await fetch(`${ENDPOINT}?${params}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: opts.signal,
    });
    requests += 1;
    const body = (await res.json().catch(() => ({}))) as YelpResponse;
    if (!res.ok) {
      // Yelp answers an unknown place with LOCATION_NOT_FOUND; skip that query, not the run.
      if (body.error?.code === 'LOCATION_NOT_FOUND') return requests;
      throw new Error(body.error?.description ?? `Yelp API error ${res.status}`);
    }
    const businesses = body.businesses ?? [];
    const stop = await onPage(businesses.map(toSourced));
    if (stop === true || businesses.length < PAGE_SIZE) break;
  }
  return requests;
}
