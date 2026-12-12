import type { MetadataRoute } from 'next';
import { site } from '@/content/site';
import { industries } from '@/content/industries';
import { locationPages } from '@/content/locations';
import { guides } from '@/content/guides';

/** Public marketing routes only. The /app CRM and auth pages stay out. */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return [
    { url: site.url, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${site.url}/book`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    ...industries.map((industry) => ({
      url: `${site.url}/${industry.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.9,
    })),
    ...locationPages.map((l) => ({
      url: `${site.url}${l.path}`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    { url: `${site.url}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    ...guides.map((g) => ({
      url: `${site.url}/guides/${g.slug}`,
      lastModified: new Date(g.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    })),
    {
      url: `${site.url}/apply`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${site.url}/adu-estimator`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${site.url}/lead-standards`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${site.url}/privacy`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${site.url}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
