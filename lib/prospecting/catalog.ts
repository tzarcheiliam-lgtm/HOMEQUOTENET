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
  /** Text appended to queries; anchors the search geographically. */
  where: string;
  /** Sub-areas searched in turn so one county can yield well over 60 listings. */
  areas: string[];
  /** Accepted administrative_area_level_2 values from the provider. */
  matches: string[];
}

export const TARGET_COUNTIES: County[] = [
  {
    name: 'Los Angeles',
    where: 'Los Angeles County, CA',
    areas: [
      'San Fernando Valley', 'West Los Angeles', 'South Bay', 'Pasadena', 'Santa Clarita',
      'Long Beach', 'Glendale', 'Torrance', 'Burbank', 'Santa Monica', 'Downey', 'Pomona',
    ],
    matches: ['Los Angeles County'],
  },
  {
    name: 'Ventura',
    where: 'Ventura County, CA',
    areas: ['Thousand Oaks', 'Simi Valley', 'Oxnard', 'Ventura', 'Camarillo', 'Moorpark'],
    matches: ['Ventura County'],
  },
];

/** County name for a provider's administrative_area_level_2, or null if outside target. */
export function countyFor(adminArea2: string | null | undefined): string | null {
  if (!adminArea2) return null;
  for (const c of TARGET_COUNTIES) {
    if (c.matches.some((m) => m.toLowerCase() === adminArea2.toLowerCase())) return c.name;
  }
  return null;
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
export function planQueries(niche: Niche): PlannedQuery[] {
  const out: PlannedQuery[] = [];
  for (const county of TARGET_COUNTIES) {
    for (const q of niche.queries) {
      out.push({ county: county.name, text: `${q} in ${county.where}`, term: q, place: county.where });
    }
  }
  for (const county of TARGET_COUNTIES) {
    for (const area of county.areas) {
      for (const q of niche.queries) {
        out.push({ county: county.name, text: `${q} in ${area}, ${county.where}`, term: q, place: `${area}, CA` });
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
  niche: Niche
): { ok: true; prospect: QualifiedProspect } | { ok: false; reason: Disqualification } {
  if (b.businessStatus && b.businessStatus !== 'OPERATIONAL') return { ok: false, reason: 'closed' };
  if (!b.phone) return { ok: false, reason: 'no_phone' };
  if (!isPlausibleUsPhone(b.phone)) return { ok: false, reason: 'invalid_phone' };
  // A source that names the county decides it; one that doesn't is placed by ZIP.
  const county = b.adminArea2 ? countyFor(b.adminArea2) : countyForZip(b.zip);
  if (!county) return { ok: false, reason: 'outside_target_counties' };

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
