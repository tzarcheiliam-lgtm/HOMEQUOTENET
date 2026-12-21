import Link from 'next/link';
import { ClipboardCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { missingResultsMessage, NEEDS_RESULT_HREF, type ResultViewer } from '@/lib/calls/meeting-results';

/**
 * The nag for past sales meetings with no result (lib/calls/meeting-results.ts).
 * Shown on the calls pages and the admin dashboard until the count is zero;
 * renders nothing at zero. The count comes from countMeetingsNeedingResult().
 */
export function MissingResultsBanner({
  count,
  viewer,
  className,
}: {
  count: number;
  viewer: ResultViewer;
  className?: string;
}) {
  const msg = missingResultsMessage(count, viewer);
  if (!msg) return null;
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100',
        className
      )}
    >
      <ClipboardCheck className="size-5 shrink-0 max-sm:hidden" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{msg.title}</p>
        <p className="text-sm text-amber-900/80 dark:text-amber-100/80">{msg.detail}</p>
      </div>
      <Link href={NEEDS_RESULT_HREF} className={cn(buttonVariants({ size: 'sm' }), 'shrink-0')}>
        {msg.action}
      </Link>
    </div>
  );
}
