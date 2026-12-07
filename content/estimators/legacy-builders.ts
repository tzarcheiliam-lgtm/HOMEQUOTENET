import type { ContractorEstimatorConfig } from '@/lib/estimator/types';
import { LEGACY_BUILDERS_FUNNEL } from './legacy-builders-funnel';

/**
 * Legacy Builders LA's own ADU estimator (/estimator/legacy-builders, + /design, /my-design and the
 * embed): HomeQuote's ADU funnel (trade 'adu', the same template and prices) under the builder's
 * own name, licence, phone, logo, reviews and Buildoly-style landing (./legacy-builders-funnel.ts).
 *
 * Facts are from legacy-builders-la.com (2026-12-07): "LICENSED, BONDED & INSURED · CSLB #1126676",
 * "CALL (323) 600 - 4813", service area Los Angeles County, ADU & garage conversions.
 *
 * Leads file under the "legacy-builders" client funnel (content/funnels/clients/legacy-builders-la.json,
 * contractor Legacy Builders LA), which must be published in HomeQuote before the page takes leads.
 * pricesConfirmed stays false (noindex, "example prices") until Marty's ballpark numbers replace the
 * examples in lib/adu/pricing-config.ts (or per-option overrides here).
 */
export const LEGACY_BUILDERS_ESTIMATOR: ContractorEstimatorConfig = {
  slug: 'legacy-builders',
  trade: 'adu',
  contractorName: 'Legacy Builders LA',
  licenseLabel: 'CSLB #1126676',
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
  pricesConfirmed: false,
  facts: ['Licensed, bonded & insured', 'Design, permits & build under one license', 'Free consultation'],
};
