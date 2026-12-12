import type { Metadata } from 'next';
import type { IndustryPage } from '@/content/types';
import { site } from '@/content/site';
import {
  ProblemSection,
  ProcessSection,
  ServicesSection,
  WhySection,
  FinalCta,
} from './sections';
import { FaqSection, FaqJsonLd } from './faq';
import {
  IndustryHero,
  ResultsProofSection,
  AppointmentSettingSection,
  IndustryApplySection,
  PhotoCredits,
} from './industry-sections';
import { baseOpenGraph } from '@/lib/site-metadata';
import Link from 'next/link';
import { locationPages } from '@/content/locations';
import { Container } from './primitives';

/** Title, description, canonical and Open Graph for an industry route. */
export function industryMetadata(industry: IndustryPage): Metadata {
  const url = `${site.url}/${industry.slug}`;
  return {
    title: industry.seo.title,
    description: industry.seo.description,
    alternates: { canonical: `/${industry.slug}` },
    openGraph: {
      ...baseOpenGraph,
      title: `${industry.seo.title} · ${site.name}`,
      description: industry.seo.description,
      url,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${industry.seo.title} · ${site.name}`,
      description: industry.seo.description,
    },
  };
}

/** Service schema: what the page offers and to whom. No ratings or counts. */
function ServiceJsonLd({ industry }: { industry: IndustryPage }) {
  const json = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: industry.seo.title,
    description: industry.seo.description,
    url: `${site.url}/${industry.slug}`,
    serviceType: 'Contractor lead generation and appointment setting',
    audience: { '@type': 'BusinessAudience', name: industry.navLabel },
    areaServed: { '@type': 'AdministrativeArea', name: 'Southern California' },
    provider: { '@type': 'Organization', name: site.name, url: site.url },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }}
    />
  );
}

/**
 * The shared ten-section industry landing page:
 * hero → pain points → how it works → services → proof → appointment setting
 * → why → application (CTA) → FAQ → final CTA.
 */
export function IndustryLandingPage({ industry }: { industry: IndustryPage }) {
  return (
    <>
      <ServiceJsonLd industry={industry} />
      <FaqJsonLd items={industry.faq} />

      <IndustryHero industry={industry} />
      <ProblemSection
        eyebrow="The problem"
        title={industry.pains.title}
        lead={industry.pains.lead}
        items={industry.pains.items}
      />
      <ProcessSection
        steps={industry.steps}
        title="One system, from first click to booked estimate."
        lead="Your service area, project types, qualification standard and pricing are agreed in writing before anything runs. Then the system works in four steps."
      />
      <ServicesSection
        items={industry.services.items}
        lead={industry.services.lead}
        gallery={industry.imagery.gallery}
      />
      <ResultsProofSection industry={industry} />
      <AppointmentSettingSection industry={industry} />
      <WhySection
        reasons={industry.reasons}
        photo={null}
        title={`Why ${industry.audience} use HomeQuote.`}
      />
      <IndustryApplySection industry={industry} />
      <FaqSection items={industry.faq} />
      <MarketLinks industry={industry} />
      <FinalCta
        photo={industry.imagery.hero}
        objectClassName={industry.imagery.heroPosition}
        title="See If Your Area Is Available."
        lead={`Tell us which ${industry.trade} projects you want, where you work, and how many more appointments your team can handle.`}
        ctaLabel={industry.cta}
        ctaHref="#apply"
      />
      <PhotoCredits industry={industry} />
    </>
  );
}

/**
 * Links down to this trade's city pages (/pool-contractors/san-diego, …), so
 * every city page is one click from its trade page. Renders nothing for a
 * trade without city pages.
 */
function MarketLinks({ industry }: { industry: IndustryPage }) {
  const pages = locationPages.filter((l) => l.tradeSlug === industry.slug);
  if (pages.length === 0) return null;
  return (
    <section aria-labelledby="markets-heading" className="border-t border-[var(--hq-line)] py-16 sm:py-20">
      <Container>
        <h2 id="markets-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {industry.navLabel} marketing by market
        </h2>
        <ul className="mt-8 grid gap-3 sm:grid-cols-3">
          {pages.map((l) => (
            <li key={l.path}>
              <Link
                href={l.path}
                className="hq-card block p-5 text-[15px] font-semibold transition-colors hover:border-[var(--hq-text-dim)]"
              >
                {l.cityLabel}
                <span className="mt-1 block text-sm font-normal text-[var(--hq-text-muted)]">{l.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
