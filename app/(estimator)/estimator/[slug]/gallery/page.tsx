import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FunnelGalleryPage } from '@/components/estimator/funnel/gallery-page';
import { funnelSpecFor } from '@/lib/estimator/funnel/engine';
import { ESTIMATOR_SLUGS, getEstimator } from '@/lib/estimator/registry';

type Props = { params: Promise<{ slug: string }> };

/** A builder's photo gallery (FunnelSpec.gallery): real project photos. 404 for an estimator without one. */
export function generateStaticParams() {
  return ESTIMATOR_SLUGS.filter((slug) => {
    const found = getEstimator(slug);
    return !!(found && funnelSpecFor(found.contractor)?.gallery);
  }).map((slug) => ({ slug }));
}

function load(slug: string) {
  const found = getEstimator(slug);
  const spec = found ? funnelSpecFor(found.contractor) : null;
  if (!found || !spec?.gallery) return null;
  return { ...found, spec: { ...spec, gallery: spec.gallery } };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = load((await params).slug);
  if (!data) return { title: 'Gallery not found', robots: { index: false, follow: false } };
  const { contractor, template, spec } = data;
  const title = `${spec.gallery.heading} · ${contractor.contractorName}`;
  const description = spec.gallery.subline ?? `Photos of real ${contractor.contractorName} projects.`;
  const first = spec.gallery.projects[0]?.photos[0];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/estimator/${contractor.slug}/gallery` },
    robots: template.pricesConfirmed ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: 'website', title, description, ...(first ? { images: [{ url: first.src, width: first.width, height: first.height, alt: first.alt }] } : {}) },
    twitter: { card: 'summary_large_image', title, description, ...(first ? { images: [first.src] } : {}) },
  };
}

export default async function GalleryPage({ params }: Props) {
  const data = load((await params).slug);
  if (!data) notFound();
  return <FunnelGalleryPage spec={data.spec} contractor={data.contractor} designHref={`/estimator/${data.contractor.slug}/design`} />;
}
