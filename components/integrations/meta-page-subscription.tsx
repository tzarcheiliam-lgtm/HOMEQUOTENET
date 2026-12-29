'use client';

import { useEffect, useState, useTransition } from 'react';
import { CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { checkMetaPageSubscription, subscribeMetaPage, type MetaPageSubscription } from '@/lib/actions/integrations';

/**
 * Shows whether Meta is sending a saved Page's Instant Form leads to HomeQuote, and subscribes it with the token
 * already in Vercel. Buttons are type="button": this sits inside the Pages form.
 */
export function MetaPageSubscriptionStatus({ pageId }: { pageId: string }) {
  const [state, setState] = useState<MetaPageSubscription | null>(null);
  const [checking, startCheck] = useTransition();
  const [subscribing, startSubscribe] = useTransition();

  const check = () => startCheck(async () => setState(await checkMetaPageSubscription(pageId)));
  useEffect(check, [pageId]);

  const busy = checking || subscribing;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" aria-live="polite">
      <span className="text-muted-foreground">Leads subscription:</span>
      {!state || checking ? (
        <span className="text-muted-foreground">checking…</span>
      ) : state.status === 'subscribed' ? (
        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
          <CheckCircle2 className="size-3.5" aria-hidden /> Subscribed
        </span>
      ) : (
        <span className={`inline-flex items-center gap-1 ${state.status === 'error' ? 'text-destructive' : 'font-medium text-amber-700'}`}>
          <AlertCircle className="size-3.5" aria-hidden /> {state.status === 'error' ? state.message : 'Not subscribed'}
        </span>
      )}
      {state && state.status !== 'subscribed' && !checking && (
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => startSubscribe(async () => setState(await subscribeMetaPage(pageId)))}
        >
          {subscribing ? 'Subscribing…' : 'Subscribe Page to leads'}
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={check} aria-label="Check the subscription again">
        <RefreshCw className="size-3.5" aria-hidden />
      </Button>
    </div>
  );
}
