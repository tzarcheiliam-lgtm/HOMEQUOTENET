import { ADU_MODELS, MODEL_TIER, upgradeQuestionId, type AduModel, type AduUpgrade } from '@/lib/estimator/templates/adu';
import type { ContractorEstimatorConfig, OptionOverride, Price } from '@/lib/estimator/types';
import { LEGACY_BUILDERS_FUNNEL } from './legacy-builders-funnel';

/**
 * Prices in dollars. Upgrades are Marty's own ("ADU Ballpark Pricing" sheet, returned 2026-12-12; figures in
 * thousands). Base prices were set by the owner on 2026-12-12 halfway between Marty's sheet and Buildoly's
 * published starting prices, to compete with Buildoly (Marty's sheet: studio 175 / 1 bed 210 / 2 bed 315 /
 * 3 bed 410; Buildoly: 165 / 195 / 270 / 360). Base = the standard build, all-in; each upgrade is a flat amount
 * added to any model. The homeowner sees "Starting from" the low end (bookingStep.priceDisplay). As everywhere in the ADU template, a figure is shown as a range from it to about 12%
 * above it (a ballpark is never one number); the range is only revealed after the contact step.
 */
export const LEGACY_BUILDERS_PRICES = {
  // 2026-12-17, owner: every figure 6% lower (was studio 170k / 1 bed 203k / 2 bed 293k / 3 bed 385k;
  // upgrades 25k / 19k / 5k / 3.5k), bases rounded to the nearest $1,000 (the template
  // rounds totals down to $1,000, so an odd base would show $1k lower), upgrades to $100.
  base: { studio: 160_000, '1bed': 191_000, '2bed': 275_000, '3bed': 362_000 } satisfies Record<AduModel, number>,
  upgrade: { finish: 23_500, kitchen: 17_900, bath: 4_700, storage: 3_300 } satisfies Record<AduUpgrade, number>,
};

const range = (amount: number): Partial<Price> => ({ unit: 'flat', low: amount, high: Math.round((amount * 1.12) / 100) * 100 });

/** Option overrides: each model's base, and each upgrade at every size tier (the template prices upgrades per tier). */
function priceOverrides(): Record<string, OptionOverride> {
  const out: Record<string, OptionOverride> = {};
  for (const m of ADU_MODELS) out[`model.${m}`] = { price: range(LEGACY_BUILDERS_PRICES.base[m]) };
  // Owner (2026-12-17): his top finish is called "Legacy", not "Luxe" (option id stays 'luxe').
  out['finish.luxe'] = { label: 'Legacy' };
  for (const [upgrade, amount] of Object.entries(LEGACY_BUILDERS_PRICES.upgrade) as [AduUpgrade, number][]) {
    for (const tier of new Set(Object.values(MODEL_TIER))) out[`${upgradeQuestionId(upgrade, tier)}.yes`] = { price: range(amount), ...(upgrade === 'finish' ? { label: 'Legacy finish' } : {}) };
  }
  return out;
}

/**
 * Legacy Builders LA's own ADU estimator (/estimator/legacy-builders, + /design, /my-design and the
 * embed): HomeQuote's ADU funnel (trade 'adu', the same template and steps, with Marty's own prices) under the builder's
 * own name, licence, phone, logo, reviews and Buildoly-style landing (./legacy-builders-funnel.ts).
 *
 * Facts are from legacy-builders-la.com (2026-12-07): "LICENSED, BONDED & INSURED · CSLB #1126676",
 * "CALL (323) 600 - 4813", service area Los Angeles County, ADU & garage conversions.
 *
 * Leads file under the "legacy-builders" client funnel (content/funnels/clients/legacy-builders-la.json,
 * contractor Legacy Builders LA), which must be published in HomeQuote before the page takes leads.
 * Prices are set for this contractor (LEGACY_BUILDERS_PRICES above, set as option overrides), so pricesConfirmed is
 * true: the page is indexable and shows no "example prices" note.
 */
export const LEGACY_BUILDERS_ESTIMATOR: ContractorEstimatorConfig = {
  slug: 'legacy-builders',
  trade: 'adu',
  contractorName: 'Legacy Builders LA',
  // No license number or "licensed" wording while CSLB #1126676 shows suspended (2026-12-17, bond cancelled
  // 09/20/2025): a suspended contractor may not advertise. Put 'CSLB #1126676' back once CSLB shows it active.
  licenseLabel: 'ADU design & build',
  phone: '(323) 600-4813',
  website: 'https://legacy-builders-la.com',
  logoUrl: '/estimator/legacy-builders/logo.png',
  serviceAreaLabel: 'Los Angeles County',
  funnelSlug: 'legacy-builders',
  // A quick free call booked on Legacy Builders' own HomeQuote calendar (as Pool Masters).
  calendarProvider: 'homequote',
  revealRange: 'after_contact',
  experience: 'funnel',
  funnel: LEGACY_BUILDERS_FUNNEL,
  // Mirrors the client funnel's trackingPixels.consentMode.
  adMeasurement: 'opt_out',
  pricesConfirmed: true,
  options: priceOverrides(),
  questionLabels: Object.fromEntries([...new Set(Object.values(MODEL_TIER))].map((tier) => [upgradeQuestionId('finish', tier), 'Legacy finish'])),
  facts: ['Design, permits & build with one team', 'Free consultation'],
};
