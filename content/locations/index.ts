import type { ProcessStep } from '@/content/types';
import { aduContent } from './adu';
import { poolContent } from './pool';
import { roofingContent } from './roofing';
import type {
  CityContent,
  CityInfo,
  CitySlug,
  TradeInfo,
  TradeSlug,
} from './types';

export type { CityContent, CityInfo, CitySlug, TradeInfo, TradeSlug } from './types';

/**
 * City landing pages: trades x markets. Each page's copy is written for that
 * trade in that market (content/locations/{trade}.ts), and the page is
 * rendered by components/marketing/location-page.tsx.
 */

export const trades: Record<TradeSlug, TradeInfo> = {
  'pool-contractors': {
    slug: 'pool-contractors',
    label: 'Pool Contractors',
    noun: 'pool',
    cta: 'Get More Pool Appointments',
    demand: 'pool remodeling, resurfacing and renovation',
  },
  roofing: {
    slug: 'roofing',
    label: 'Roofing',
    noun: 'roofing',
    cta: 'Get More Roofing Appointments',
    demand: 'roof replacement, repair and inspections',
  },
  'adu-builders': {
    slug: 'adu-builders',
    label: 'ADU Builders',
    noun: 'ADU',
    cta: 'Get More ADU Appointments',
    demand: 'a new accessory dwelling unit or a garage conversion',
  },
};

export const cities: Record<CitySlug, CityInfo> = {
  'los-angeles': { slug: 'los-angeles', label: 'Los Angeles', county: 'Los Angeles County' },
  'san-diego': { slug: 'san-diego', label: 'San Diego', county: 'San Diego County' },
  'orange-county': { slug: 'orange-county', label: 'Orange County', county: 'Orange County' },
};

export const tradeSlugs = Object.keys(trades) as TradeSlug[];
export const citySlugs = Object.keys(cities) as CitySlug[];

const contentByTrade: Record<TradeSlug, Record<CitySlug, CityContent>> = {
  'pool-contractors': poolContent,
  roofing: roofingContent,
  'adu-builders': aduContent,
};

export function getLocationContent(trade: TradeSlug, city: CitySlug): CityContent {
  return contentByTrade[trade][city];
}

export function isCitySlug(value: string): value is CitySlug {
  return Object.prototype.hasOwnProperty.call(cities, value);
}

/** The four-step system, with the nouns of one trade and one market. */
export function locationSteps(trade: TradeSlug, city: CitySlug): ProcessStep[] {
  const t = trades[trade];
  const c = cities[city];
  return [
    {
      step: '01',
      title: 'Set the area and the work',
      description: `We agree your ${c.label} cities, project types and minimum job size in writing before anything runs.`,
    },
    {
      step: '02',
      title: 'Run the campaigns',
      description: `We build and run the ads and landing pages aimed at homeowners looking for ${t.demand}.`,
    },
    {
      step: '03',
      title: 'Qualify and follow up',
      description:
        'Every inquiry is checked against your standard and followed up until the homeowner books or says no.',
    },
    {
      step: '04',
      title: 'Appointments on your calendar',
      description:
        'Qualified homeowners are booked into the times you have made available. You run the estimate and the close.',
    },
  ];
}

export const locationPages: {
  tradeSlug: string;
  citySlug: string;
  path: string;
  title: string;
  description: string;
  tradeLabel: string;
  cityLabel: string;
}[] = tradeSlugs.flatMap((tradeSlug) =>
  citySlugs.map((citySlug) => {
    const { seo } = getLocationContent(tradeSlug, citySlug);
    return {
      tradeSlug,
      citySlug,
      path: `/${tradeSlug}/${citySlug}`,
      title: seo.title,
      description: seo.description,
      tradeLabel: trades[tradeSlug].label,
      cityLabel: cities[citySlug].label,
    };
  })
);
