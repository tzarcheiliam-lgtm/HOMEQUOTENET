/**
 * Guide content model. Article bodies are typed blocks rendered by
 * components/marketing/guide-body.tsx, not raw HTML or MDX.
 *
 * Inline links inside any text use [label](/path) markup; the renderer turns
 * them into <Link>s and tests/guides.test.ts checks every target is a real
 * route.
 */

export type GuideBlock =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; style: 'bullet' | 'number' | 'check'; items: string[]; title?: string }
  | { type: 'table'; caption?: string; headers: string[]; rows: string[][] }
  | { type: 'callout'; title: string; text: string };

export type GuideMeta = {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
};

export type GuideArticle = GuideMeta & {
  /** On-page H1 (can be longer than the <title>). */
  heading: string;
  /** Short standfirst under the H1. */
  lead: string;
  /** Trade label for the card eyebrow. */
  topic: string;
  body: GuideBlock[];
};
