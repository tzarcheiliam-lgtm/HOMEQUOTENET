import Link from 'next/link';
import type { GuideArticle, GuideMeta } from '@/content/guides/types';
import { site } from '@/content/site';
import { Container, Cta, Eyebrow } from './primitives';
import { GuideBody, guideAnchor } from './guide-body';

export const GUIDE_LOGO = 'https://homequotenet.com/icon.png';

const dateFmt = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
export const formatGuideDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

const org = {
  '@type': 'Organization',
  name: site.name,
  url: site.url,
};

export function GuideJsonLd({ guide }: { guide: GuideArticle }) {
  const url = `${site.url}/guides/${guide.slug}`;
  const json = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.heading,
      description: guide.description,
      datePublished: guide.publishedAt,
      dateModified: guide.updatedAt,
      author: org,
      publisher: { ...org, logo: { '@type': 'ImageObject', url: GUIDE_LOGO } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: site.url },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: `${site.url}/guides` },
        { '@type': 'ListItem', position: 3, name: guide.title, item: url },
      ],
    },
  ];
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }}
    />
  );
}

export function GuideBreadcrumbs({ current }: { current?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-[var(--hq-text-dim)]">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li>
          <Link href="/" className="hover:text-[var(--hq-text)]">Home</Link>
        </li>
        <li aria-hidden="true">/</li>
        <li>
          {current ? (
            <Link href="/guides" className="hover:text-[var(--hq-text)]">Guides</Link>
          ) : (
            <span aria-current="page" className="text-[var(--hq-text-muted)]">Guides</span>
          )}
        </li>
        {current ? (
          <>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="min-w-0 truncate text-[var(--hq-text-muted)]">{current}</li>
          </>
        ) : null}
      </ol>
    </nav>
  );
}

export function GuideCard({ guide, topic }: { guide: GuideMeta; topic?: string }) {
  return (
    <Link
      href={`/guides/${guide.slug}`}
      className="hq-card hq-card-hover group flex h-full flex-col p-6 sm:p-7"
    >
      {topic ? <Eyebrow>{topic}</Eyebrow> : null}
      <h3 className="mt-3 text-balance text-xl font-semibold tracking-tight text-[var(--hq-text)]">
        {guide.title}
      </h3>
      <p className="mt-3 flex-1 text-pretty text-[15px] leading-7 text-[var(--hq-text-muted)]">
        {guide.description}
      </p>
      <p className="mt-5 text-sm font-medium text-[var(--hq-accent-bright)]">
        {guide.readingMinutes} min read
        <span aria-hidden="true" className="ml-2 inline-block transition-transform group-hover:translate-x-1">→</span>
      </p>
    </Link>
  );
}

export function GuideArticleView({
  guide,
  related,
}: {
  guide: GuideArticle;
  related: (GuideMeta & { topic?: string })[];
}) {
  const toc = guide.body.filter((b) => b.type === 'heading' && b.level === 2);
  return (
    <>
      <GuideJsonLd guide={guide} />
      <article>
        <header className="border-b border-[var(--hq-line)] pb-10 pt-12 sm:pb-14 sm:pt-16">
          <Container>
            <div className="mx-auto max-w-[70ch]">
              <GuideBreadcrumbs current={guide.title} />
              <div className="mt-8">
                <Eyebrow>{guide.topic}</Eyebrow>
              </div>
              <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-[var(--hq-text)] sm:text-5xl sm:leading-[1.1]">
                {guide.heading}
              </h1>
              <p className="mt-5 text-pretty text-lg leading-8 text-[var(--hq-text-muted)]">{guide.lead}</p>
              <p className="mt-6 text-sm text-[var(--hq-text-dim)]">
                By {site.name} · Published{' '}
                <time dateTime={guide.publishedAt}>{formatGuideDate(guide.publishedAt)}</time>
                {guide.updatedAt !== guide.publishedAt ? (
                  <>
                    {' '}· Updated <time dateTime={guide.updatedAt}>{formatGuideDate(guide.updatedAt)}</time>
                  </>
                ) : null}{' '}
                · {guide.readingMinutes} min read
              </p>
            </div>
          </Container>
        </header>

        <Container className="pb-8 pt-10 sm:pt-12">
          <div className="mx-auto max-w-[70ch]">
            {toc.length ? (
              <nav aria-label="In this guide" className="hq-card p-5 sm:p-6">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--hq-text-dim)]">
                  In this guide
                </p>
                <ol className="mt-3 space-y-2 text-[15px] leading-6">
                  {toc.map((b) =>
                    b.type === 'heading' ? (
                      <li key={b.text}>
                        <a
                          href={`#${guideAnchor(b.text)}`}
                          className="text-[var(--hq-text-muted)] hover:text-[var(--hq-text)]"
                        >
                          {b.text}
                        </a>
                      </li>
                    ) : null
                  )}
                </ol>
              </nav>
            ) : null}
            <GuideBody blocks={guide.body} />
          </div>
        </Container>
      </article>

      <Container className="pb-8">
        <div className="mx-auto max-w-[70ch]">
          <GuideCta />
        </div>
      </Container>

      <section aria-labelledby="related-guides" className="border-t border-[var(--hq-line)] py-14 sm:py-20">
        <Container>
          <h2 id="related-guides" className="text-2xl font-semibold tracking-tight text-[var(--hq-text)]">
            Related
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((g) => (
              <GuideCard key={g.slug} guide={g} topic={g.topic} />
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}

/** Soft call to action at the end of every guide. */
export function GuideCta() {
  return (
    <div className="hq-card mt-14 p-6 sm:p-9">
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-[var(--hq-text)]">
        Want us to run this for you?
      </h2>
      <p className="mt-3 text-pretty text-base leading-7 text-[var(--hq-text-muted)]">
        HomeQuote Network runs the ads and landing pages, follows up with and qualifies every
        inquiry, and books qualified homeowners onto your calendar, for a flat monthly management
        fee. Pricing is confirmed before launch. Applying does not create an agreement.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Cta href="/apply">Check if your area is available</Cta>
        <Link
          href="/lead-standards"
          className="text-sm font-medium text-[var(--hq-text-muted)] underline-offset-4 hover:text-[var(--hq-text)] hover:underline"
        >
          Read our qualification standard
        </Link>
      </div>
    </div>
  );
}
