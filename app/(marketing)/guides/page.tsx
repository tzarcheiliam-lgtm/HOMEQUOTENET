import type { Metadata } from 'next';
import { guideArticles } from '@/content/guides';
import { site } from '@/content/site';
import { baseOpenGraph } from '@/lib/site-metadata';
import { Container, Eyebrow } from '@/components/marketing/primitives';
import { GuideBreadcrumbs, GuideCard } from '@/components/marketing/guide-article';

const title = 'Guides for Home-Service Contractors';
const description =
  'Practical guides for pool, roofing, ADU and remodeling contractors on getting qualified homeowner inquiries, following up fast and booking more appointments.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/guides' },
  openGraph: {
    ...baseOpenGraph,
    title: `${title} · ${site.name}`,
    description,
    url: `${site.url}/guides`,
  },
  twitter: { card: 'summary_large_image', title: `${title} · ${site.name}`, description },
};

export default function GuidesIndexPage() {
  const json = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Guides for home-service contractors',
      description,
      url: `${site.url}/guides`,
      isPartOf: { '@type': 'WebSite', name: site.name, url: site.url },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: guideArticles.map((g, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: g.title,
          url: `${site.url}/guides/${g.slug}`,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: site.url },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: `${site.url}/guides` },
      ],
    },
  ];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
      <Container className="pb-20 pt-12 sm:pb-28 sm:pt-16">
        <GuideBreadcrumbs />
        <div className="mt-8 max-w-3xl">
          <Eyebrow>Guides</Eyebrow>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-[var(--hq-text)] sm:text-5xl">
            Guides for home-service contractors
          </h1>
          <p className="mt-4 text-pretty text-lg leading-8 text-[var(--hq-text-muted)]">
            Plain-language playbooks on getting qualified homeowner inquiries, following up fast and
            filling your calendar with appointments worth driving to.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {guideArticles.map((g) => (
            <GuideCard key={g.slug} guide={g} topic={g.topic} />
          ))}
        </div>
      </Container>
    </>
  );
}
