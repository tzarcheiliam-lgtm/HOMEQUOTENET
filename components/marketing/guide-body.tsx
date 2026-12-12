import Link from 'next/link';
import type { ReactNode } from 'react';
import type { GuideBlock } from '@/content/guides/types';
import { cn } from '@/lib/utils';

const LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;

/** Turns [label](/path) markup in guide text into internal <Link>s. */
export function GuideText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LINK.lastIndex = 0;
  while ((match = LINK.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <Link
        key={match.index}
        href={match[2]}
        className="font-medium text-[var(--hq-accent-bright)] underline decoration-[var(--hq-accent-dim)] underline-offset-4 transition-colors hover:text-[var(--hq-text)]"
      >
        {match[1]}
      </Link>
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function guideAnchor(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="mt-1 size-4 shrink-0 text-[var(--hq-accent-bright)]" fill="none" aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case 'heading':
      return block.level === 2 ? (
        <h2
          id={guideAnchor(block.text)}
          className="mt-14 scroll-mt-24 text-balance text-2xl font-semibold tracking-tight text-[var(--hq-text)] sm:text-3xl"
        >
          {block.text}
        </h2>
      ) : (
        <h3
          id={guideAnchor(block.text)}
          className="mt-9 scroll-mt-24 text-balance text-lg font-semibold text-[var(--hq-text)] sm:text-xl"
        >
          {block.text}
        </h3>
      );
    case 'paragraph':
      return (
        <p className="mt-5 text-pretty text-base leading-8 text-[var(--hq-text-muted)] sm:text-[17px]">
          <GuideText text={block.text} />
        </p>
      );
    case 'list': {
      const Tag = block.style === 'number' ? 'ol' : 'ul';
      const isCheck = block.style === 'check';
      const list = (
        <Tag
          className={cn(
            'space-y-3 text-base leading-7 text-[var(--hq-text-muted)] sm:text-[17px] sm:leading-8',
            !isCheck && block.style === 'bullet' && 'list-disc pl-6 marker:text-[var(--hq-accent-bright)]',
            !isCheck && block.style === 'number' && 'list-decimal pl-6 marker:font-semibold marker:text-[var(--hq-accent-bright)]'
          )}
        >
          {block.items.map((item) => (
            <li key={item} className={cn(isCheck && 'flex list-none gap-3')}>
              {isCheck ? <CheckIcon /> : null}
              <span className="min-w-0">
                <GuideText text={item} />
              </span>
            </li>
          ))}
        </Tag>
      );
      if (isCheck) {
        return (
          <div className="hq-card mt-7 p-5 sm:p-7">
            {block.title ? (
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.14em] text-[var(--hq-accent-bright)]">
                {block.title}
              </p>
            ) : null}
            {list}
          </div>
        );
      }
      return <div className="mt-5">{list}</div>;
    }
    case 'table':
      return (
        <figure className="mt-7">
          {block.caption ? (
            <figcaption className="mb-3 text-sm font-semibold text-[var(--hq-text)]">{block.caption}</figcaption>
          ) : null}
          <div className="overflow-x-auto rounded-xl border border-[var(--hq-line)]" tabIndex={0}>
            <table className="w-full min-w-[34rem] border-collapse text-left text-sm leading-6">
              <thead className="bg-[var(--hq-surface)] text-[var(--hq-text)]">
                <tr>
                  {block.headers.map((h, i) => (
                    <th key={i} scope="col" className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-[var(--hq-text-muted)]">
                {block.rows.map((row, r) => (
                  <tr key={r} className="border-t border-[var(--hq-line)]">
                    {row.map((cell, c) =>
                      c === 0 ? (
                        <th key={c} scope="row" className="px-4 py-3 font-medium text-[var(--hq-text)]">
                          {cell}
                        </th>
                      ) : (
                        <td key={c} className="px-4 py-3 align-top">
                          {cell}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      );
    case 'callout':
      return (
        <aside className="mt-8 rounded-xl border border-[var(--hq-accent-dim)] bg-[var(--hq-accent-glow)] p-5 sm:p-6">
          <p className="text-base font-semibold text-[var(--hq-text)]">{block.title}</p>
          <p className="mt-2 text-pretty text-base leading-7 text-[var(--hq-text-muted)]">
            <GuideText text={block.text} />
          </p>
        </aside>
      );
  }
}

export function GuideBody({ blocks }: { blocks: GuideBlock[] }) {
  return (
    <div>
      {blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}
