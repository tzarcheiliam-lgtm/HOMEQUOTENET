import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { site, disclaimers } from '@/content/site';
import {
  generalContractorsIndustry,
  poolIndustry,
  roofingIndustry,
} from '@/content/industries';
import {
  cities,
  citySlugs,
  getLocationContent,
  isCitySlug,
  locationSteps,
  trades,
  tradeSlugs,
  type CitySlug,
  type TradeSlug,
} from '@/content/locations';
import { baseOpenGraph } from '@/lib/site-metadata';
import { Container, Section, SectionHeading, Cta, Pill, Disclosure } from './primitives';
import { PhotoBackdrop } from './photo';
import { ProcessSection, FinalCta } from './sections';
import { FaqSection, FaqJsonLd } from './faq';

/*
  City landing pages (/pool-contractors/san-diego, /roofing/orange-county, ...).
  They reuse the industry page's sections, tokens and hero treatment, so they
  read as part of the same site. The copy is per trade and per market, in
  content/locations.
*/

const heroByTrade = {
  'pool-contractors': { imagery: poolIndustry.imagery },
  roofing: { imagery: roofingIndustry.imagery },
  // ADU builders share the remodeling photography until they have their own.
  'adu-builders': { imagery: generalContractorsIndustry.imagery },
} as const;

export function locationStaticParams() {
  return citySlugs.map((city) => ({ city }));
}

/** Social card for a city page, in the same design as the trade pages' cards. */
export function locationOgCard(trade: TradeSlug, city: CitySlug) {
  const { seo } = getLocationContent(trade, city);
  return { alt: `${seo.title} — ${site.name}`, headline: seo.title, subline: cities[city].county };
}

export function resolveCity(city: string): CitySlug | null {
  return isCitySlug(city) ? city : null;
}

export function locationMetadata(trade: TradeSlug, city: CitySlug): Metadata {
  const { seo } = getLocationContent(trade, city);
  const path = `/${trade}/${city}`;
  return {
    title: seo.title,
    description: seo.description,
    alternates: { canonical: path },
    openGraph: {
      ...baseOpenGraph,
      title: `${seo.title} · ${site.name}`,
      description: seo.description,
      url: `${site.url}${path}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${seo.title} · ${site.name}`,
      description: seo.description,
    },
  };
}

function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

function Prose({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="space-y-5">
      {paragraphs.map((p) => (
        <p key={p} className="text-pretty text-base leading-7 text-[var(--hq-text-muted)] sm:text-[17px] sm:leading-8">
          {p}
        </p>
      ))}
    </div>
  );
}

export function LocationPage({ trade, city }: { trade: TradeSlug; city: CitySlug }) {
  const t = trades[trade];
  const c = cities[city];
  const content = getLocationContent(trade, city);
  const { imagery } = heroByTrade[trade];
  const path = `/${trade}/${city}`;
  const url = `${site.url}${path}`;

  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: content.seo.title,
    description: content.seo.description,
    url,
    serviceType: 'Contractor marketing and appointment setting',
    areaServed: { '@type': 'AdministrativeArea', name: c.county },
    provider: { '@type': 'Organization', name: site.name, url: site.url },
  };

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: site.url },
      { '@type': 'ListItem', position: 2, name: t.label, item: `${site.url}/${trade}` },
      { '@type': 'ListItem', position: 3, name: c.label, item: url },
    ],
  };

  const otherCities = citySlugs.filter((s) => s !== city);
  const otherTrades = tradeSlugs.filter((s) => s !== trade);
  const credited = [imagery.hero].filter((photo) => 'credit' in photo && photo.credit);

  return (
    <>
      <JsonLd data={service} />
      <FaqJsonLd items={content.faq} />
      <JsonLd data={breadcrumbs} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <PhotoBackdrop
          photo={imagery.hero}
          scrim="hero"
          priority
          objectClassName={imagery.heroPosition}
        />
        <Container className="relative">
          <div className="hq-rise max-w-3xl py-20 sm:py-24 lg:py-28">
            <nav aria-label="Breadcrumb" className="mb-5 text-xs text-[var(--hq-text-muted)]">
              <Link href="/" className="hover:text-[var(--hq-text)] hover:underline">Home</Link>
              <span aria-hidden="true"> / </span>
              <Link href={`/${trade}`} className="hover:text-[var(--hq-text)] hover:underline">{t.label}</Link>
              <span aria-hidden="true"> / </span>
              <span className="text-[var(--hq-text)]">{c.label}</span>
            </nav>
            <Pill tone="accent">
              <span className="inline-block size-1.5 rounded-full bg-[var(--hq-accent-bright)] hq-pulse" />
              {content.eyebrow}
            </Pill>
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-[1.06] tracking-tight text-[var(--hq-text)] [text-shadow:0_1px_24px_rgb(2_20_40/0.6)] sm:text-5xl lg:text-[3.4rem]">
              {content.headline}
            </h1>
            <p className="mt-6 text-pretty text-lg leading-8 text-[var(--hq-text-muted)]">
              {content.sub}
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Cta href="/apply">
                {t.cta}
                <ArrowRight className="size-4" />
              </Cta>
              <Cta href="#areas" variant="secondary">
                Where We Run Campaigns
              </Cta>
            </div>
          </div>
          <p className="relative pb-6 text-xs leading-5 text-[var(--hq-text-muted)]">
            {imagery.disclosure}
          </p>
        </Container>
      </section>

      {/* Why this trade, in this market */}
      <Section id="why-here">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <SectionHeading title={content.whyTitle} />
          </div>
          <div className="lg:col-span-7">
            <Prose paragraphs={content.why} />
          </div>
        </div>
      </Section>

      {/* Areas in the market */}
      <Section id="areas" className="border-y border-[var(--hq-line)] bg-[var(--hq-bg-raised)]">
        <SectionHeading eyebrow={c.county} title={content.areasTitle} lead={content.areasLead} />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {content.areas.map((area) => (
            <article key={area.name} className="hq-card hq-card-hover p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[var(--hq-line-strong)] bg-[var(--hq-surface-2)] text-[var(--hq-accent-bright)]">
                <MapPin className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-[var(--hq-text)]">{area.name}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--hq-text-muted)]">{area.note}</p>
            </article>
          ))}
        </div>
      </Section>

      {/* Housing stock */}
      <Section id="housing">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <SectionHeading title={content.stockTitle} />
          </div>
          <div className="lg:col-span-7">
            <Prose paragraphs={content.stock} />
          </div>
        </div>
      </Section>

      {/* Service-area targeting */}
      <Section id="targeting" className="border-y border-[var(--hq-line)] bg-[var(--hq-bg-raised)]">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <SectionHeading eyebrow="Service area" title={content.targetingTitle} />
          </div>
          <div className="lg:col-span-7">
            <Prose paragraphs={content.targeting} />
            <Disclosure className="mt-8">
              {disclaimers.pricing} {disclaimers.noGuarantee}
            </Disclosure>
          </div>
        </div>
      </Section>

      <ProcessSection
        steps={locationSteps(trade, city)}
        title={`How the work runs for ${c.label} ${t.label.toLowerCase()}.`}
        lead="Your service area, project types and qualification standard are agreed in writing before anything runs."
      />

      <FaqSection items={content.faq} />

      {/* Related pages */}
      <Section id="related" className="border-t border-[var(--hq-line)]">
        <SectionHeading
          eyebrow="Keep exploring"
          title="Related markets and trades."
          lead={`The full ${t.noun} program is on the main page, and we assign coverage market by market across Southern California.`}
        />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <div className="hq-card p-6">
            <h3 className="text-base font-semibold text-[var(--hq-text)]">The program</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href={`/${trade}`} className="font-semibold text-[var(--hq-accent-bright)] hover:underline">
                  {t.label} marketing overview
                </Link>
              </li>
              <li>
                <Link href="/apply" className="font-semibold text-[var(--hq-accent-bright)] hover:underline">
                  Apply to work with us
                </Link>
              </li>
            </ul>
          </div>
          <div className="hq-card p-6">
            <h3 className="text-base font-semibold text-[var(--hq-text)]">
              {t.label} in other markets
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {otherCities.map((slug) => (
                <li key={slug}>
                  <Link
                    href={`/${trade}/${slug}`}
                    className="font-semibold text-[var(--hq-accent-bright)] hover:underline"
                  >
                    {t.label} in {cities[slug].label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="hq-card p-6">
            <h3 className="text-base font-semibold text-[var(--hq-text)]">
              Other trades in {c.label}
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {otherTrades.map((slug) => (
                <li key={slug}>
                  <Link
                    href={`/${slug}/${city}`}
                    className="font-semibold text-[var(--hq-accent-bright)] hover:underline"
                  >
                    {trades[slug].label} in {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <FinalCta
        photo={imagery.hero}
        objectClassName={imagery.heroPosition}
        title={`See If ${c.label} Is Available.`}
        lead={`Tell us which ${t.noun} projects you want, where you work in ${c.county}, and how many more appointments your team can handle.`}
        ctaLabel={t.cta}
        ctaHref="/apply"
      />

      {credited.length ? (
        <Container>
          <p className="pb-10 text-xs leading-6 text-[var(--hq-text-dim)]">
            Photography via Unsplash:{' '}
            {credited.map((photo) =>
              'credit' in photo && photo.credit ? (
                <a
                  key={photo.src}
                  href={photo.credit.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-2 hover:text-[var(--hq-text-muted)] hover:underline"
                >
                  {photo.credit.name}
                </a>
              ) : null
            )}
            .
          </p>
        </Container>
      ) : null}
    </>
  );
}
