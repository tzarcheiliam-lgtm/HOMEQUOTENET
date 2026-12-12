import { notFound } from 'next/navigation';
import {
  LocationPage,
  locationMetadata,
  locationStaticParams,
  resolveCity,
} from '@/components/marketing/location-page';

const TRADE = 'pool-contractors';

export const dynamicParams = false;

export function generateStaticParams() {
  return locationStaticParams();
}

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }) {
  const city = resolveCity((await params).city);
  if (!city) notFound();
  return locationMetadata(TRADE, city);
}

export default async function PoolCityPage({ params }: { params: Promise<{ city: string }> }) {
  const city = resolveCity((await params).city);
  if (!city) notFound();
  return <LocationPage trade={TRADE} city={city} />;
}
