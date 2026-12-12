import type { FaqItem } from '@/content/types';

export type TradeSlug = 'pool-contractors' | 'roofing' | 'adu-builders';
export type CitySlug = 'los-angeles' | 'san-diego' | 'orange-county';

/** Copy that is unique to one trade in one market. Nothing here is templated. */
export type CityContent = {
  seo: { title: string; description: string };
  eyebrow: string;
  /** The page's single H1 (trade + city). */
  headline: string;
  sub: string;

  whyTitle: string;
  why: string[];

  areasTitle: string;
  areasLead: string;
  areas: { name: string; note: string }[];

  stockTitle: string;
  stock: string[];

  targetingTitle: string;
  targeting: string[];

  faq: FaqItem[];
};

export type TradeInfo = {
  slug: TradeSlug;
  /** Label on the parent trade page and in breadcrumbs. */
  label: string;
  /** Lower-case noun for sentences. */
  noun: string;
  /** The parent trade page's primary CTA label. */
  cta: string;
  /** What the campaigns look for, used in the shared step copy. */
  demand: string;
};

export type CityInfo = {
  slug: CitySlug;
  label: string;
  /** areaServed name for JSON-LD. */
  county: string;
};
