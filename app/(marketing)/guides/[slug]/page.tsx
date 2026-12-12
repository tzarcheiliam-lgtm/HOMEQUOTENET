import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getGuide, guideArticles } from '@/content/guides';
import { site } from '@/content/site';
import { baseOpenGraph } from '@/lib/site-metadata';
import { GuideArticleView } from '@/components/marketing/guide-article';

export const dynamicParams = false;

export function generateStaticParams() {
  return guideArticles.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  const fullTitle = `${guide.title} · ${site.name}`;
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      ...baseOpenGraph,
      type: 'article',
      title: fullTitle,
      description: guide.description,
      url: `${site.url}/guides/${guide.slug}`,
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
      authors: [site.name],
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description: guide.description },
  };
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();
  const related = guideArticles.filter((g) => g.slug !== guide.slug);
  return <GuideArticleView guide={guide} related={related} />;
}
