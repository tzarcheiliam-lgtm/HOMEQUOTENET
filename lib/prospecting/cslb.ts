/**
 * California Contractors State License Board (CSLB) master list → call list.
 *
 * The CSLB publishes every renewed (or expired-but-renewable) contractor
 * license for free, with business name, address, phone and license
 * classifications: https://www.cslb.ca.gov/onlineservices/dataportal/ContractorList
 * Download "License Master" (CSV). It is the one source here that is the
 * official record rather than a map listing, and the classification tells
 * you the trade, so a list can be cut for any niche.
 *
 * Pure functions only. scripts/cslb-to-prospects.ts reads the file and writes a
 * CSV that scripts/import-prospects.ts then dedupes and loads. The header
 * names are matched loosely (case, spaces and dashes ignored) because the
 * board has renamed columns before; if a needed column is missing the error
 * lists the headers it did find.
 */
import { isPlausibleUsPhone } from '@/lib/calls/import';
import { NICHES, countyForZip } from './catalog';

/** Classification codes per niche slug, as CSLB writes them with the dash removed ("C-39" → "C39"). */
export const CSLB_CLASSES: Record<string, string[]> = {
  general: ['B'],
  kitchen_bath: ['B', 'B2'],
  adu: ['B', 'B2'],
  deck_patio: ['B', 'C5'],
  roofing: ['C39'],
  fencing: ['C13'],
  hvac: ['C20'],
  plumbing: ['C36'],
  electrical: ['C10'],
  landscaping: ['C27'],
  painting: ['C33'],
  pool: ['C53'],
  flooring: ['C15', 'C54'],
  windows_doors: ['C17'],
  concrete: ['C8', 'C29'],
  stucco_siding: ['C35'],
  solar: ['C46'],
  insulation: ['C2'],
  tree_service: ['D49'],
};

export const CSLB_NICHE_SLUGS = Object.keys(CSLB_CLASSES);

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Columns {
  license: string | null;
  name: string;
  address: string | null;
  city: string | null;
  zip: string | null;
  phone: string;
  status: string | null;
  classes: string;
}

/** Finds the columns we need in a CSLB header row, or says which are missing. */
export function findColumns(headers: string[]): { ok: true; cols: Columns } | { ok: false; error: string } {
  const by = new Map(headers.map((h) => [norm(h), h]));
  const pick = (...names: string[]) => {
    for (const n of names) if (by.has(n)) return by.get(n)!;
    for (const n of names) for (const [k, v] of by) if (k.startsWith(n)) return v;
    return null;
  };
  const name = pick('businessname', 'name');
  const phone = pick('businessphone', 'busphone', 'phone');
  // Real header is "Classifications(s)", which norm() turns into "classificationss".
  const classes = pick('classifications', 'classification');
  if (!name || !phone || !classes) {
    return {
      ok: false,
      error: `This does not look like the CSLB License Master file. Missing: ${[
        !name && 'business name',
        !phone && 'business phone',
        !classes && 'classifications',
      ]
        .filter(Boolean)
        .join(', ')}. Columns found: ${headers.join(', ')}`,
    };
  }
  return {
    ok: true,
    cols: {
      license: pick('licenseno', 'licensenumber'),
      name,
      address: pick('mailingaddress', 'busaddr1', 'busaddress'),
      city: pick('city', 'buscity'),
      zip: pick('zipcode', 'buszipcode', 'buszip'),
      phone,
      status: pick('primarystatus', 'status'),
      classes,
    },
  };
}

/** "A| B| C10| C-20" (real format: pipe plus space) → ["A", "B", "C10", "C20"]. */
export function parseClasses(raw: string): string[] {
  return raw
    .split(/[|;,/]/)
    .map((c) => c.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);
}

/**
 * A renewed or still-renewable license in good standing. The real PrimaryStatus
 * values are "CLEAR" or abbreviated suspensions ("Contr Bond Susp", "Work Comp Susp",
 * "SOS Suspension"...), so match "susp" rather than "suspend".
 */
export function isActiveStatus(status: string | null | undefined): boolean {
  return !/expired|cancel|revok|susp|inactive|delinquen/i.test(status ?? '');
}

export interface CslbOptions {
  /** Niche slug from NICHES; picks the classification codes. */
  niche: string;
  /** Keep only these counties (names as in TARGET_COUNTIES). Default: both. */
  counties?: string[];
}

export interface CslbRow {
  company_name: string;
  phone: string;
  city: string;
  county: string;
  state: string;
  category: string;
  niche: string;
  notes: string;
}

export interface CslbSummary {
  rows: number;
  wrongTrade: number;
  inactive: number;
  noPhone: number;
  outsideTarget: number;
  kept: number;
}

export function convertCslb(
  records: Record<string, string>[],
  opts: CslbOptions
): { ok: true; rows: CslbRow[]; summary: CslbSummary } | { ok: false; error: string } {
  const niche = NICHES.find((n) => n.slug === opts.niche);
  const wanted = CSLB_CLASSES[opts.niche];
  if (!niche || !wanted) {
    return { ok: false, error: `No CSLB classification mapped for "${opts.niche}". Use one of: ${CSLB_NICHE_SLUGS.join(', ')}` };
  }
  if (records.length === 0) return { ok: false, error: 'The file has no rows.' };

  // parseCsv lower-cases headers and swaps spaces for underscores; match on that.
  const found = findColumns(Object.keys(records[0]));
  if (!found.ok) return found;
  const { cols } = found;
  const counties = opts.counties?.length ? opts.counties : ['Los Angeles', 'Ventura'];

  const summary: CslbSummary = { rows: records.length, wrongTrade: 0, inactive: 0, noPhone: 0, outsideTarget: 0, kept: 0 };
  const rows: CslbRow[] = [];
  for (const r of records) {
    const classes = parseClasses(r[cols.classes] ?? '');
    if (!classes.some((c) => wanted.includes(c))) {
      summary.wrongTrade += 1;
      continue;
    }
    if (cols.status && !isActiveStatus(r[cols.status])) {
      summary.inactive += 1;
      continue;
    }
    const phone = (r[cols.phone] ?? '').trim();
    if (!phone || !isPlausibleUsPhone(phone)) {
      summary.noPhone += 1;
      continue;
    }
    const county = countyForZip(cols.zip ? r[cols.zip] : null);
    if (!county || !counties.includes(county)) {
      summary.outsideTarget += 1;
      continue;
    }
    const license = cols.license ? (r[cols.license] ?? '').trim() : '';
    rows.push({
      company_name: (r[cols.name] ?? '').trim(),
      phone,
      city: cols.city ? (r[cols.city] ?? '').trim() : '',
      county,
      state: 'CA',
      category: classes.join(' '),
      niche: niche.label,
      notes: license ? `CSLB license #${license}` : 'CSLB license list',
    });
  }
  const named = rows.filter((r) => r.company_name);
  summary.kept = named.length;
  return { ok: true, rows: named, summary };
}

const CSV_COLUMNS: (keyof CslbRow)[] = ['company_name', 'phone', 'city', 'county', 'state', 'category', 'niche', 'notes'];

/** The rows as CSV text in the layout scripts/import-prospects.ts reads. */
export function toCsv(rows: CslbRow[]): string {
  const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
}
