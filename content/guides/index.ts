import type { GuideArticle, GuideMeta } from './types';
import { poolRemodelingLeads } from './pool-remodeling-leads';
import { roofingLeadGeneration } from './roofing-lead-generation';
import { aduBuilderLeads } from './adu-builder-leads';
import { speedToLeadForContractors } from './speed-to-lead-for-contractors';

export type { GuideArticle, GuideBlock, GuideMeta } from './types';

/** Full articles, in display order. */
export const guideArticles: GuideArticle[] = [
  poolRemodelingLeads,
  roofingLeadGeneration,
  aduBuilderLeads,
  speedToLeadForContractors,
];

/** Index metadata (no bodies). */
export const guides: GuideMeta[] = guideArticles.map(
  ({ slug, title, description, publishedAt, updatedAt, readingMinutes }) => ({
    slug,
    title,
    description,
    publishedAt,
    updatedAt,
    readingMinutes,
  })
);

export function getGuide(slug: string): GuideArticle | undefined {
  return guideArticles.find((g) => g.slug === slug);
}
