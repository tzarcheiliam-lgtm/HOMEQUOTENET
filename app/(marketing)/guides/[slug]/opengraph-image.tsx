import { notFound } from 'next/navigation';
import { renderOgCard, ogSize } from '@/components/marketing/og-card';
import { getGuide, guides } from '@/content/guides';

/* Each guide declares its own openGraph (type article), which drops the inherited image. */
export const runtime = 'nodejs';
export const alt = 'HomeQuote Network guide';
export const size = ogSize;
export const contentType = 'image/png';

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const guide = getGuide((await params).slug);
  if (!guide) notFound();
  return renderOgCard({ headline: guide.heading, subline: 'A guide from HomeQuote Network' });
}
