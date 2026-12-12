import { renderOgCard, ogSize } from '@/components/marketing/og-card';

/* The guides index declares its own openGraph metadata, which drops the inherited image. */
export const runtime = 'nodejs';
export const alt = 'Guides for home-service contractors · HomeQuote Network';
export const size = ogSize;
export const contentType = 'image/png';

export default function OpengraphImage() {
  return renderOgCard({ headline: 'Guides for home-service contractors.', subline: 'Leads, booked appointments and speed to lead.' });
}
