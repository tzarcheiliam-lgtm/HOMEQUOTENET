import './globals.css';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { rootMetadata } from '@/lib/site-metadata';

/*
  Site-wide link-preview defaults. Icons and the fallback og:image are file
  conventions in this folder: favicon.ico, icon.png, apple-icon.png,
  opengraph-image.tsx (also used for the Twitter/X card) and manifest.ts.
*/
export const metadata: Metadata = rootMetadata;

export const viewport: Viewport = {
  maximumScale: 1,
};

// Brand type: Sora for headlines and the wordmark, DM Sans for body text.
// Bundled in app/fonts (variable, latin) rather than next/font/google, so a
// build never depends on downloading from Google Fonts (it failed builds twice).
const sora = localFont({
  src: './fonts/sora-latin-wght-normal.woff2',
  weight: '100 800',
  variable: '--font-sora',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});
const dmSans = localFont({
  src: './fonts/dm-sans-latin-wght-normal.woff2',
  weight: '100 1000',
  variable: '--font-dm-sans',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sora.variable} ${dmSans.variable} ${dmSans.className}`}>
      <body className="min-h-[100dvh] bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
