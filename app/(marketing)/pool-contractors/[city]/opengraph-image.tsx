import { notFound } from 'next/navigation';
import { renderOgCard, ogSize } from '@/components/marketing/og-card';
import { locationOgCard, resolveCity } from '@/components/marketing/location-page';

/*
  Required, not redundant: the city page declares its own `openGraph`
  metadata, which drops any inherited image. Same card design as the parent
  trade page, with the city in the headline.
*/
export const runtime = 'nodejs';
export const size = ogSize;
export const contentType = 'image/png';

export async function generateImageMetadata({ params }: { params: Promise<{ city: string }> }) {
  const city = resolveCity((await params).city);
  if (!city) notFound();
  return [{ id: 'card', alt: locationOgCard('pool-contractors', city).alt, size: ogSize, contentType }];
}

export default async function OpengraphImage({ params }: { params: Promise<{ city: string }> }) {
  const city = resolveCity((await params).city);
  if (!city) notFound();
  const card = locationOgCard('pool-contractors', city);
  return renderOgCard({ headline: card.headline, subline: card.subline });
}
