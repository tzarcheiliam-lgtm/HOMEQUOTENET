/**
 * Pure core of "Refresh Prospects": what to search for, how to judge a
 * result, and how to split the haul between callers. No I/O, so every rule
 * here is unit-tested directly and the provider stays a thin fetch layer.
 */
import {
  isPlausibleUsPhone,
  looksPoolCleaningOnly,
  normalizeCompanyName,
  toE164,
  toWebsiteDomain,
} from '@/lib/calls/import';

/* ---- Niches ---------------------------------------------------------------- */

export interface Niche {
  slug: string;
  label: string;
  /** Search phrases, most specific first. Each becomes one text query per county. */
  queries: string[];
  /** Google Places primary types that count as a match; empty = judge by name/queries only. */
  types: string[];
}

export const NICHES: Niche[] = [
  {
    slug: 'pool',
    label: 'Pool Contractors',
    queries: ['pool remodeling contractor', 'pool resurfacing contractor', 'pool builder'],
    types: ['swimming_pool_contractor', 'general_contractor', 'contractor'],
  },
  { slug: 'general', label: 'General Contractors', queries: ['general contractor', 'home remodeling contractor'], types: ['general_contractor', 'contractor'] },
  { slug: 'roofing', label: 'Roofing Contractors', queries: ['roofing contractor', 'roof repair company'], types: ['roofing_contractor', 'contractor'] },
  { slug: 'fencing', label: 'Fencing Contractors', queries: ['fence contractor', 'fence installation company'], types: ['fence_contractor', 'contractor'] },
  { slug: 'hvac', label: 'HVAC Contractors', queries: ['HVAC contractor', 'air conditioning contractor'], types: ['hvac_contractor', 'contractor'] },
  { slug: 'plumbing', label: 'Plumbing Contractors', queries: ['plumbing contractor', 'plumber'], types: ['plumber', 'contractor'] },
  { slug: 'electrical', label: 'Electrical Contractors', queries: ['electrical contractor', 'electrician'], types: ['electrician', 'contractor'] },
  { slug: 'landscaping', label: 'Landscaping / Hardscaping Contractors', queries: ['landscaping contractor', 'hardscape contractor'], types: ['landscaper', 'contractor'] },
  { slug: 'painting', label: 'Painting Contractors', queries: ['painting contractor', 'house painter'], types: ['painter', 'contractor'] },
  { slug: 'kitchen_bath', label: 'Kitchen & Bathroom Remodeling Contractors', queries: ['kitchen remodeling contractor', 'bathroom remodeling contractor'], types: ['general_contractor', 'contractor'] },
  { slug: 'adu', label: 'ADU Builders', queries: ['ADU builder', 'accessory dwelling unit contractor', 'backyard guest house builder'], types: ['general_contractor', 'contractor'] },
  { slug: 'solar', label: 'Solar Installers', queries: ['solar installation company', 'solar panel contractor'], types: ['solar_energy_contractor', 'contractor'] },
  { slug: 'flooring', label: 'Flooring Contractors', queries: ['flooring contractor', 'hardwood floor installation', 'tile installation contractor'], types: ['flooring_contractor', 'contractor'] },
  { slug: 'windows_doors', label: 'Window & Door Contractors', queries: ['window installation contractor', 'door replacement company'], types: ['window_installation_service', 'contractor'] },
  { slug: 'garage_doors', label: 'Garage Door Companies', queries: ['garage door installation', 'garage door repair company'], types: ['garage_door_supplier', 'contractor'] },
  { slug: 'concrete', label: 'Concrete & Masonry Contractors', queries: ['concrete contractor', 'masonry contractor', 'driveway paving contractor'], types: ['contractor'] },
  { slug: 'stucco_siding', label: 'Stucco & Siding Contractors', queries: ['stucco contractor', 'siding installation contractor'], types: ['contractor'] },
  { slug: 'deck_patio', label: 'Deck & Patio Builders', queries: ['deck builder', 'patio cover contractor', 'pergola builder'], types: ['general_contractor', 'contractor'] },
  { slug: 'foundation', label: 'Foundation & Waterproofing Contractors', queries: ['foundation repair contractor', 'waterproofing contractor'], types: ['contractor'] },
  { slug: 'insulation', label: 'Insulation Contractors', queries: ['insulation contractor', 'attic insulation company'], types: ['contractor'] },
  { slug: 'tree_service', label: 'Tree Service Companies', queries: ['tree service company', 'tree trimming and removal'], types: ['contractor'] },
  { slug: 'restoration', label: 'Water & Fire Damage Restoration', queries: ['water damage restoration company', 'fire damage restoration'], types: ['contractor'] },
];

export const CUSTOM_NICHE_SLUG = 'custom';

/** Resolves a slug (or custom text) to the niche definition used for a run. */
export function resolveNiche(slug: string, customText?: string | null): Niche | null {
  if (slug === CUSTOM_NICHE_SLUG) {
    const text = (customText ?? '').trim().replace(/\s+/g, ' ');
    if (text.length < 3) return null;
    const label = text.replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      slug: CUSTOM_NICHE_SLUG,
      label,
      queries: [/contractor|company|service/i.test(text) ? text : `${text} contractor`],
      types: [],
    };
  }
  return NICHES.find((n) => n.slug === slug) ?? null;
}

/* ---- Markets --------------------------------------------------------------- */

export interface County {
  name: string; // as stored in contractor_prospects.county
  /** Two-letter state, stored in contractor_prospects.state; also checked against Google's state. */
  state: string;
  /** Text appended to queries; anchors the search geographically. */
  where: string;
  /** Sub-areas searched in turn so one county can yield well over 60 listings. */
  areas: string[];
  /** Accepted administrative_area_level_2 values from the provider. */
  matches: string[];
}

const county = (name: string, state: string, areas: string[]): County => ({
  name,
  state,
  where: `${name} County, ${state}`,
  areas,
  matches: [`${name} County`],
});

/**
 * Where Find New Prospects searches. Each market is a few counties with the
 * cities inside them; a run searches the chosen markets in this order until it
 * has enough, so once Los Angeles is all duplicates it carries on into the
 * next market instead of coming back empty. Same Google search everywhere.
 */
export interface Market {
  slug: string;
  label: string;
  counties: County[];
  /** The market's clock, for the "their local time" note when it isn't Pacific. */
  timeZone: string;
}

export const MARKETS: Market[] = [
  {
    slug: 'la_ventura',
    label: 'Los Angeles + Ventura',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('Los Angeles', 'CA', [
        'San Fernando Valley', 'West Los Angeles', 'South Bay', 'Pasadena', 'Santa Clarita',
        'Long Beach', 'Glendale', 'Torrance', 'Burbank', 'Santa Monica', 'Downey', 'Pomona',
        'Malibu', 'Calabasas', 'Agoura Hills', 'Encino', 'Woodland Hills', 'Northridge', 'Whittier',
        'West Covina', 'Arcadia', 'Claremont', 'Lancaster', 'Palmdale', 'Palos Verdes', 'Culver City',
      ]),
      county('Ventura', 'CA', ['Thousand Oaks', 'Simi Valley', 'Oxnard', 'Ventura', 'Camarillo', 'Moorpark', 'Westlake Village', 'Ojai', 'Newbury Park']),
    ],
  },
  {
    slug: 'san_diego',
    label: 'San Diego',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('San Diego', 'CA', [
        'San Diego', 'Chula Vista', 'Oceanside', 'Escondido', 'Carlsbad', 'El Cajon', 'Vista',
        'San Marcos', 'Encinitas', 'La Mesa', 'Poway', 'Santee', 'Rancho Bernardo', 'La Jolla', 'Ramona',
      ]),
    ],
  },
  {
    slug: 'santa_barbara',
    label: 'Santa Barbara',
    timeZone: 'America/Los_Angeles',
    counties: [county('Santa Barbara', 'CA', ['Santa Barbara', 'Goleta', 'Santa Maria', 'Lompoc', 'Carpinteria', 'Montecito', 'Solvang', 'Buellton', 'Orcutt'])],
  },
  {
    slug: 'orange',
    label: 'Orange County',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('Orange', 'CA', [
        'Irvine', 'Anaheim', 'Santa Ana', 'Huntington Beach', 'Newport Beach', 'Costa Mesa', 'Mission Viejo',
        'Laguna Niguel', 'San Clemente', 'Yorba Linda', 'Fullerton', 'Orange', 'Tustin', 'Lake Forest', 'Dana Point',
      ]),
    ],
  },
  {
    slug: 'inland_empire',
    label: 'Inland Empire',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('Riverside', 'CA', ['Riverside', 'Corona', 'Temecula', 'Murrieta', 'Moreno Valley', 'Palm Springs', 'Palm Desert', 'Indio', 'Menifee', 'Eastvale']),
      county('San Bernardino', 'CA', ['Rancho Cucamonga', 'Ontario', 'Fontana', 'Upland', 'Redlands', 'Chino Hills', 'San Bernardino', 'Victorville', 'Yucaipa']),
    ],
  },
  {
    slug: 'sacramento',
    label: 'Sacramento',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('Sacramento', 'CA', ['Sacramento', 'Elk Grove', 'Folsom', 'Citrus Heights', 'Rancho Cordova', 'Carmichael', 'Fair Oaks']),
      county('Placer', 'CA', ['Roseville', 'Rocklin', 'Lincoln', 'Auburn', 'Granite Bay']),
    ],
  },
  {
    slug: 'seattle',
    label: 'Seattle area',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('King', 'WA', ['Seattle', 'Bellevue', 'Redmond', 'Kirkland', 'Kent', 'Renton', 'Sammamish', 'Issaquah', 'Federal Way', 'Auburn', 'Bothell']),
      county('Snohomish', 'WA', ['Everett', 'Lynnwood', 'Edmonds', 'Marysville', 'Mill Creek', 'Snohomish']),
      county('Pierce', 'WA', ['Tacoma', 'Puyallup', 'Gig Harbor', 'Lakewood', 'University Place']),
    ],
  },
  {
    slug: 'portland',
    label: 'Portland',
    timeZone: 'America/Los_Angeles',
    counties: [
      county('Multnomah', 'OR', ['Portland', 'Gresham', 'Troutdale']),
      county('Washington', 'OR', ['Beaverton', 'Hillsboro', 'Tigard', 'Tualatin', 'Sherwood']),
      county('Clackamas', 'OR', ['Lake Oswego', 'West Linn', 'Oregon City', 'Happy Valley', 'Wilsonville']),
    ],
  },
  {
    slug: 'phoenix',
    label: 'Phoenix',
    timeZone: 'America/Phoenix',
    counties: [
      county('Maricopa', 'AZ', ['Phoenix', 'Scottsdale', 'Mesa', 'Chandler', 'Gilbert', 'Tempe', 'Glendale', 'Peoria', 'Surprise', 'Goodyear', 'Queen Creek', 'Paradise Valley']),
    ],
  },
  {
    slug: 'las_vegas',
    label: 'Las Vegas',
    timeZone: 'America/Los_Angeles',
    counties: [county('Clark', 'NV', ['Las Vegas', 'Henderson', 'North Las Vegas', 'Summerlin', 'Enterprise', 'Spring Valley', 'Boulder City'])],
  },
  {
    slug: 'austin',
    label: 'Austin',
    timeZone: 'America/Chicago',
    counties: [
      county('Travis', 'TX', ['Austin', 'Lakeway', 'Pflugerville', 'Bee Cave', 'Westlake Hills']),
      county('Williamson', 'TX', ['Round Rock', 'Cedar Park', 'Georgetown', 'Leander']),
    ],
  },
  {
    slug: 'dallas',
    label: 'Dallas–Fort Worth',
    timeZone: 'America/Chicago',
    counties: [
      county('Dallas', 'TX', ['Dallas', 'Irving', 'Garland', 'Richardson', 'Mesquite', 'University Park']),
      county('Collin', 'TX', ['Plano', 'Frisco', 'McKinney', 'Allen', 'Prosper']),
      county('Tarrant', 'TX', ['Fort Worth', 'Arlington', 'Southlake', 'Keller', 'Grapevine']),
    ],
  },
  {
    slug: 'houston',
    label: 'Houston',
    timeZone: 'America/Chicago',
    counties: [
      county('Harris', 'TX', ['Houston', 'Katy', 'Cypress', 'Humble', 'Pasadena', 'Spring', 'Bellaire']),
      county('Fort Bend', 'TX', ['Sugar Land', 'Missouri City', 'Richmond', 'Fulshear']),
      county('Montgomery', 'TX', ['The Woodlands', 'Conroe', 'Magnolia']),
    ],
  },
  {
    slug: 'denver',
    label: 'Denver',
    timeZone: 'America/Denver',
    counties: [
      county('Denver', 'CO', ['Denver']),
      county('Arapahoe', 'CO', ['Aurora', 'Centennial', 'Englewood', 'Littleton', 'Greenwood Village']),
      county('Jefferson', 'CO', ['Lakewood', 'Arvada', 'Golden', 'Evergreen', 'Wheat Ridge']),
      county('Douglas', 'CO', ['Highlands Ranch', 'Castle Rock', 'Parker', 'Lone Tree']),
    ],
  },
];

/** Whole hours a zone is ahead of Los Angeles right now (Phoenix is +1 in winter, 0 in summer). */
export function hoursAheadOfLA(timeZone: string, now: Date = new Date()): number {
  const wall = (tz: string) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(now)
        .map((x) => [x.type, x.value])
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  };
  return Math.round((wall(timeZone) - wall('America/Los_Angeles')) / 3_600_000);
}

/** What a click searches when no market is picked: the markets you named first, LA then outward. */
export const DEFAULT_MARKETS = ['la_ventura', 'san_diego', 'santa_barbara', 'seattle'];

/** Los Angeles + Ventura: the original target, still the ZIP-based fallback and the CSLB default. */
export const TARGET_COUNTIES: County[] = MARKETS[0].counties;

/** Counties for the chosen markets, in market order; unknown slugs are ignored. */
export function countiesForMarkets(slugs: string[] | null | undefined): County[] {
  const chosen = slugs?.length ? slugs : DEFAULT_MARKETS;
  return MARKETS.filter((m) => chosen.includes(m.slug)).flatMap((m) => m.counties);
}

/** The market a stored county + state belongs to. */
export function marketFor(countyName: string | null | undefined, state: string | null | undefined): Market | null {
  if (!countyName) return null;
  const st = (state ?? 'CA').toUpperCase();
  return (
    MARKETS.find((m) => m.counties.some((c) => c.name.toLowerCase() === countyName.toLowerCase() && c.state === st)) ?? null
  );
}

/**
 * The county a provider's administrative_area_level_2 names, among `counties`,
 * or null. When the provider also names the state, it must match too, so
 * "Washington County" means Oregon's only.
 */
export function matchCounty(
  adminArea2: string | null | undefined,
  adminArea1: string | null | undefined,
  counties: County[] = TARGET_COUNTIES
): County | null {
  if (!adminArea2) return null;
  const a2 = adminArea2.toLowerCase();
  const a1 = adminArea1?.trim().toUpperCase() || null;
  return counties.find((c) => c.matches.some((m) => m.toLowerCase() === a2) && (!a1 || a1 === c.state)) ?? null;
}

/** County name for a provider's administrative_area_level_2, or null if outside target. */
export function countyFor(adminArea2: string | null | undefined, counties: County[] = TARGET_COUNTIES): string | null {
  return matchCounty(adminArea2, null, counties)?.name ?? null;
}

/**
 * County from a ZIP, for sources that don't name one (Yelp, the CSLB list).
 * ZIP ranges are only an approximation of county lines, so the few ZIPs inside
 * these ranges that belong to Orange, San Bernardino or Riverside are carved
 * out, and a ZIP that straddles the Los Angeles / Ventura line goes to Ventura.
 * Google names the county itself, and that always wins over this.
 */
const VENTURA_ZIPS = new Set([
  '91319', '91320', '91358', '91359', '91360', '91361', '91362', '91377',
  ...Array.from({ length: 67 }, (_, i) => String(93000 + i)).filter((z) => z >= '93001' && z <= '93066'),
  '93094', '93099',
]);
const LA_ZIP_CARVE_OUTS = new Set([
  // Orange County
  '90620', '90621', '90622', '90623', '90624', '90630', '90631', '90632', '90680', '90720', '90721', '90740', '90742', '90743',
  // San Bernardino / Riverside
  '91701', '91708', '91709', '91710', '91729', '91730', '91737', '91739', '91743', '91752', '91758', '91759', '91761', '91762', '91763', '91764', '91784', '91785', '91786',
]);
const LA_HIGH_DESERT_ZIPS = new Set([
  '93510', '93532', '93534', '93535', '93536', '93539', '93543', '93544', '93550', '93551', '93552', '93553', '93563', '93591',
]);

export function countyForZip(zip: string | null | undefined): string | null {
  const z = (zip ?? '').trim().slice(0, 5);
  if (!/^\d{5}$/.test(z)) return null;
  if (VENTURA_ZIPS.has(z)) return 'Ventura';
  if (LA_HIGH_DESERT_ZIPS.has(z)) return 'Los Angeles';
  const n = Number(z);
  const inLaRange = (n >= 90001 && n <= 90899) || (n >= 91001 && n <= 91899);
  return inLaRange && !LA_ZIP_CARVE_OUTS.has(z) ? 'Los Angeles' : null;
}

/* ---- Query plan ------------------------------------------------------------ */

export interface PlannedQuery {
  county: string;
  /** Full text query ("pool builder in Pasadena, Los Angeles County, CA") for text-search sources. */
  text: string;
  /** Just the phrase ("pool builder"), for sources that take a term and a place separately. */
  term: string;
  /** Just the place ("Pasadena, CA"), the other half of term + place. */
  place: string;
}

/**
 * The searches to run, in priority order: every query phrase for the county
 * as a whole, then each phrase per sub-area. The runner stops early once it
 * has enough, so a small ask costs a few requests and a big one fans out.
 */
export function planQueries(niche: Niche, counties: County[] = TARGET_COUNTIES): PlannedQuery[] {
  const out: PlannedQuery[] = [];
  for (const county of counties) {
    for (const q of niche.queries) {
      out.push({ county: county.name, text: `${q} in ${county.where}`, term: q, place: county.where });
    }
  }
  for (const county of counties) {
    for (const area of county.areas) {
      for (const q of niche.queries) {
        out.push({ county: county.name, text: `${q} in ${area}, ${county.where}`, term: q, place: `${area}, ${county.state}` });
      }
    }
  }
  return out;
}

/* ---- Provider result → prospect --------------------------------------------- */

/** What any provider must hand back for one listing. */
export interface SourcedBusiness {
  externalSource: string;
  externalId: string;
  name: string;
  phone: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  adminArea2: string | null; // county as the provider names it
  /** State as the provider names it ("CA"); optional, checked when given. */
  adminArea1?: string | null;
  zip: string | null;
  types: string[];
  primaryType: string | null;
  rating: number | null;
  reviewCount: number | null;
  businessStatus: string | null;
  mapsUrl: string | null;
}

export interface QualifiedProspect {
  company_name: string;
  phone: string;
  phone_e164: string;
  website: string | null;
  website_domain: string | null;
  address: string | null;
  city: string | null;
  county: string;
  state: string;
  zip: string | null;
  primary_services: string[];
  category: string | null;
  niche: string;
  rating: number | null;
  review_count: number | null;
  business_status: string | null;
  maps_url: string | null;
  external_source: string;
  external_id: string;
  is_pool_cleaning_only: boolean;
}

export type Disqualification =
  | 'closed'
  | 'no_phone'
  | 'invalid_phone'
  | 'outside_target_counties'
  | 'niche_mismatch';

/**
 * Turns a listing into a prospect, or says why it does not qualify. Strict on
 * the things a caller cannot work around (no number, closed, wrong county),
 * lenient on type matching because providers tag contractors inconsistently —
 * a name or type that plainly matches the niche is enough.
 */
export function qualify(
  b: SourcedBusiness,
  niche: Niche,
  counties: County[] = TARGET_COUNTIES
): { ok: true; prospect: QualifiedProspect } | { ok: false; reason: Disqualification } {
  if (b.businessStatus && b.businessStatus !== 'OPERATIONAL') return { ok: false, reason: 'closed' };
  if (!b.phone) return { ok: false, reason: 'no_phone' };
  if (!isPlausibleUsPhone(b.phone)) return { ok: false, reason: 'invalid_phone' };
  // A source that names the county decides it; one that doesn't is placed by ZIP.
  // Only LA + Ventura have a ZIP table; elsewhere a source must name the county.
  const zipCounty = b.adminArea2 ? null : countyForZip(b.zip);
  const place = b.adminArea2
    ? matchCounty(b.adminArea2, b.adminArea1, counties)
    : (counties.find((c) => c.name === zipCounty && c.state === 'CA') ?? null);
  if (!place) return { ok: false, reason: 'outside_target_counties' };
  const county = place.name;

  const services = humanizeTypes(b.types);
  const hay = `${b.name} ${b.types.join(' ')} ${b.primaryType ?? ''}`.toLowerCase().replace(/_/g, ' ');
  const typeMatch = niche.types.length > 0 && b.types.some((t) => niche.types.includes(t));
  const keywordMatch = niche.queries.some((q) =>
    q
      .toLowerCase()
      .replace(/\b(contractor|company|services?|in)\b/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .some((w) => hay.includes(w))
  );
  if (!typeMatch && !keywordMatch) return { ok: false, reason: 'niche_mismatch' };

  return {
    ok: true,
    prospect: {
      company_name: b.name.trim(),
      phone: b.phone,
      phone_e164: toE164(b.phone)!,
      website: b.website,
      website_domain: toWebsiteDomain(b.website),
      address: b.address,
      city: b.city,
      county,
      state: place.state,
      zip: b.zip,
      primary_services: services,
      category: b.primaryType ?? null,
      niche: niche.label,
      rating: b.rating,
      review_count: b.reviewCount,
      business_status: b.businessStatus,
      maps_url: b.mapsUrl,
      external_source: b.externalSource,
      external_id: b.externalId,
      is_pool_cleaning_only:
        niche.slug === 'pool' && looksPoolCleaningOnly(services, b.primaryType, b.name),
    },
  };
}

/** "swimming_pool_contractor" → "Swimming pool contractor"; drops generic tags. */
export function humanizeTypes(types: string[]): string[] {
  const skip = new Set(['point_of_interest', 'establishment', 'store', 'locality', 'political']);
  return Array.from(
    new Set(
      types
        .filter((t) => !skip.has(t))
        .map((t) => t.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()))
    )
  );
}

/* ---- Dedupe against the whole database -------------------------------------- */

export interface ExistingKeys {
  phones: Set<string>;    // phone_e164
  domains: Set<string>;   // website_domain
  nameCity: Set<string>;  // normalized name|city
  external: Set<string>;  // source:id
}

export function keyNameCity(name: string, city: string | null): string {
  return `${normalizeCompanyName(name)}|${(city ?? '').toLowerCase().trim()}`;
}

/**
 * True if this business is already anywhere in the prospect history —
 * archived, do-not-call, assigned to anyone, ever called. Also records the
 * business so a second copy inside the same run is caught too.
 */
export function isDuplicate(p: QualifiedProspect, seen: ExistingKeys): boolean {
  return isDuplicateKeys(
    {
      company_name: p.company_name,
      city: p.city,
      phone_e164: p.phone_e164,
      website_domain: p.website_domain,
      external: `${p.external_source}:${p.external_id}`,
    },
    seen
  );
}

/** The identity fields every prospect source (API or CSV) can supply. */
export interface DuplicateProbe {
  company_name: string;
  city: string | null;
  phone_e164: string | null;
  website_domain: string | null;
  /** `source:id` for sourced listings; CSV rows have none. */
  external?: string | null;
}

/** Same check as isDuplicate, for anything that is not a QualifiedProspect (e.g. an uploaded CSV row). */
export function isDuplicateKeys(p: DuplicateProbe, seen: ExistingKeys): boolean {
  const nc = keyNameCity(p.company_name, p.city);
  const dup =
    (!!p.external && seen.external.has(p.external)) ||
    (!!p.phone_e164 && seen.phones.has(p.phone_e164)) ||
    (!!p.website_domain && seen.domains.has(p.website_domain)) ||
    (!!p.city && seen.nameCity.has(nc));
  if (p.external) seen.external.add(p.external);
  if (p.phone_e164) seen.phones.add(p.phone_e164);
  if (p.website_domain) seen.domains.add(p.website_domain);
  if (p.city) seen.nameCity.add(nc);
  return dup;
}

/* ---- Split between callers -------------------------------------------------- */

/**
 * Deals prospects round-robin so each caller gets an equal share and no
 * company appears on two lists. With one caller it is simply the first N.
 */
export function distribute<T>(items: T[], callerIds: string[], perCaller: number): Map<string, T[]> {
  const out = new Map<string, T[]>(callerIds.map((id) => [id, []]));
  if (callerIds.length === 0) return out;
  let i = 0;
  for (const item of items) {
    const id = callerIds[i % callerIds.length];
    const bucket = out.get(id)!;
    if (bucket.length < perCaller) bucket.push(item);
    i += 1;
    if (callerIds.every((c) => out.get(c)!.length >= perCaller)) break;
  }
  return out;
}
