/**
 * Turns the CSLB "License Master" download into a call list for one niche.
 *
 *   1. Download License Master (CSV, free):
 *      https://www.cslb.ca.gov/onlineservices/dataportal/ContractorList
 *   2. npx tsx scripts/cslb-to-prospects.ts <LicenseMaster.csv> --niche=roofing [--county=Ventura] [--out=roofing.csv]
 *   3. node scripts/import-prospects.ts roofing.csv                 # report only
 *      node scripts/import-prospects.ts roofing.csv --apply --batch=cslb-roofing-2026-11
 *
 * Counts only are printed; no names or numbers go to the console.
 * Run from the repo root so the @/ imports resolve.
 */
import fs from 'node:fs';
import { parseCsv } from '../lib/calls/csv.ts';
import { CSLB_NICHE_SLUGS, convertCslb, toCsv } from '../lib/prospecting/cslb.ts';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const niche = flag('niche');
const county = flag('county');
const out = flag('out') ?? `cslb-${niche ?? 'list'}.csv`;

if (!file || !niche) {
  console.error('usage: npx tsx scripts/cslb-to-prospects.ts <LicenseMaster.csv> --niche=<slug> [--county="Los Angeles"|Ventura] [--out=file.csv]');
  console.error(`niches: ${CSLB_NICHE_SLUGS.join(', ')}`);
  process.exit(1);
}

const records = parseCsv(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
const result = convertCslb(records, { niche, counties: county ? [county] : undefined });
if (!result.ok) {
  console.error(result.error);
  process.exit(1);
}
const s = result.summary;
console.log(`=== CSLB → ${niche} ===`);
console.log(`  license rows              ${s.rows}`);
console.log(`  other trades              ${s.wrongTrade}`);
console.log(`  expired/cancelled/etc.    ${s.inactive}`);
console.log(`  no usable phone           ${s.noPhone}`);
console.log(`  outside Los Angeles/Ventura ${s.outsideTarget}`);
console.log(`  written                   ${s.kept}  → ${out}`);
fs.writeFileSync(out, toCsv(result.rows));
