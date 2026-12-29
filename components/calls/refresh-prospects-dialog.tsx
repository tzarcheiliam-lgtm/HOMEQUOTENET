'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { RefreshCw, X, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { NICHES, CUSTOM_NICHE_SLUG, MARKETS, DEFAULT_MARKETS, hoursAheadOfLA } from '@/lib/prospecting/catalog';
import { PROSPECT_SOURCES } from '@/lib/prospecting/sources';
import type { CallerOption } from '@/lib/calls/callers';
import { AssigneePicker, splitLine } from './assignee-picker';

/**
 * "Refresh Prospects": pick a niche, who gets them and how many, then watch
 * real businesses get sourced, checked against the whole prospect history and
 * added to the call list. Progress arrives as a newline-delimited JSON stream
 * from /api/calls/refresh, so each stage shows the moment the server reaches
 * it rather than after everything is done.
 */

type Phase = 'form' | 'running' | 'done' | 'not_configured' | 'error';

interface Summary {
  added: number;
  duplicates: number;
  unqualified: number; stopped?: string;
}

export function RefreshProspectsDialog({
  assignees,
  connectedSources = [],
}: {
  assignees: CallerOption[];
  /** Ids of the sources whose key is set on the server. */
  connectedSources?: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('form');
  const [niche, setNiche] = useState(NICHES[0].slug);
  const [customNiche, setCustomNiche] = useState('');
  const [callers, setCallers] = useState<string[]>([]);
  const [perCaller, setPerCaller] = useState(100);
  const [sources, setSources] = useState<string[]>(connectedSources);
  const [markets, setMarkets] = useState<string[]>(DEFAULT_MARKETS);
  const [messages, setMessages] = useState<string[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<{ envVar: string; provider: string } | null>(null);

  const reset = () => {
    setPhase('form');
    setMessages([]);
    setSummary(null);
    setError(null);
    setMissing(null);
  };

  const onOpenChange = (next: boolean) => {
    if (!next && phase === 'running') return; // never close mid-run
    setOpen(next);
    if (!next) reset();
  };

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setPhase('running');
    setMessages([]);
    setError(null);
    try {
      const callerIds = callers.filter((id) => assignees.some((a) => a.id === id));
      if (callerIds.length === 0) throw new Error('Pick who gets these prospects.');
      const res = await fetch('/api/calls/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nicheSlug: niche,
          customNiche: niche === CUSTOM_NICHE_SLUG ? customNiche : null,
          callerIds,
          perCaller,
          sources: sources.length ? sources : undefined,
          markets: MARKETS.map((m) => m.slug).filter((m) => markets.includes(m)),
        }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;
      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === 'progress') setMessages((m) => [...m, ev.message]);
          else if (ev.type === 'done') {
            setSummary({ added: ev.added, duplicates: ev.duplicates, unqualified: ev.unqualified, stopped: ev.stopped });
            setPhase('done');
            finished = true;
            router.refresh(); // the table behind the dialog picks up the new rows
          } else if (ev.type === 'not_configured') {
            setMissing({ envVar: ev.envVar, provider: ev.provider });
            setPhase('not_configured');
            finished = true;
          } else if (ev.type === 'error') {
            setError(ev.message);
            setPhase('error');
            finished = true;
          }
        }
      }
      if (!finished) {
        setError('The connection closed before the run finished.');
        setPhase('error');
      }
    } catch (err) {
      setError((err as Error).message);
      setPhase('error');
    }
  }

  const nicheLabel =
    niche === CUSTOM_NICHE_SLUG
      ? customNiche || 'your niche'
      : (NICHES.find((n) => n.slug === niche)?.label ?? niche);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button variant="outline">
          <RefreshCw className="size-4" aria-hidden="true" />
          Refresh Prospects
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-6 shadow-lg focus:outline-none"
          onEscapeKeyDown={(e) => phase === 'running' && e.preventDefault()}
          onPointerDownOutside={(e) => phase === 'running' && e.preventDefault()}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold">
                {phase === 'running'
                  ? 'Finding New Prospects…'
                  : phase === 'done'
                    ? 'Prospects Added'
                    : 'Refresh Prospects'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {phase === 'form'
                  ? 'Source real contractor businesses from Google Maps in the markets you pick and add them to the call list.'
                  : phase === 'running'
                    ? `Sourcing ${nicheLabel}. This can take a minute.`
                    : phase === 'done'
                      ? 'The new prospects are already in the table behind this dialog.'
                      : phase === 'not_configured'
                        ? 'The interface is ready; a business-data source still needs to be connected.'
                        : 'The run stopped before it could finish.'}
              </Dialog.Description>
            </div>
            {phase !== 'running' ? (
              <Dialog.Close asChild>
                <Button variant="ghost" size="sm" aria-label="Close">
                  <X className="size-4" />
                </Button>
              </Dialog.Close>
            ) : null}
          </div>

          {phase === 'form' ? (
            <form onSubmit={run} className="mt-6 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="rp-niche">1. Choose niche</Label>
                <Select id="rp-niche" value={niche} onChange={(e) => setNiche(e.target.value)}>
                  {NICHES.map((n) => (
                    <option key={n.slug} value={n.slug}>
                      {n.label}
                    </option>
                  ))}
                  <option value={CUSTOM_NICHE_SLUG}>Other / Custom Niche</option>
                </Select>
                {niche === CUSTOM_NICHE_SLUG ? (
                  <Input
                    aria-label="Custom niche"
                    placeholder="e.g. Solar installers"
                    value={customNiche}
                    onChange={(e) => setCustomNiche(e.target.value)}
                    minLength={3}
                    maxLength={80}
                    required
                    autoFocus
                  />
                ) : null}
              </div>

              <AssigneePicker assignees={assignees} selected={callers} onChange={setCallers} legend="2. Who gets them" />

              <div className="space-y-1.5">
                <Label htmlFor="rp-count">3. Number of prospects (per person)</Label>
                <Input
                  id="rp-count"
                  type="number"
                  min={1}
                  max={250}
                  value={perCaller}
                  onChange={(e) => setPerCaller(Number(e.target.value) || 0)}
                  required
                  className="w-32"
                />
                <p className="text-xs text-muted-foreground">
                  {splitLine(assignees, callers, perCaller)}{' '}
                  Anything already in your prospect history is skipped.
                </p>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">4. Markets</legend>
                <div className="flex flex-wrap gap-2">
                  {MARKETS.map((m) => {
                    const on = markets.includes(m.slug);
                    const ahead = hoursAheadOfLA(m.timeZone);
                    return (
                      <label
                        key={m.slug}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${
                          on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => setMarkets((cur) => (on ? cur.filter((x) => x !== m.slug) : [...cur, m.slug]))}
                          className="sr-only"
                        />
                        {m.label}
                        {ahead > 0 ? (
                          <span className={`text-xs ${on ? 'opacity-80' : 'text-muted-foreground'}`}>+{ahead}h</span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  Searched in this order until there are enough, so when one market is all duplicates the run moves on
                  to the next. +1h / +2h = ahead of LA, so call them earlier in your day.
                </p>
              </fieldset>

              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">5. Where to look</legend>
                <ul className="space-y-1.5">
                  {PROSPECT_SOURCES.map((src) => {
                    const connected = connectedSources.includes(src.id);
                    return (
                      <li key={src.id}>
                        <label className={`flex items-start gap-2 text-sm ${connected ? 'cursor-pointer' : 'opacity-60'}`}>
                          <input
                            type="checkbox"
                            className="mt-1"
                            disabled={!connected}
                            checked={connected && sources.includes(src.id)}
                            onChange={(e) =>
                              setSources((cur) => (e.target.checked ? [...cur, src.id] : cur.filter((x) => x !== src.id)))
                            }
                          />
                          <span>
                            <span className="font-medium">{src.label}</span>
                            {connected ? null : (
                              <span className="ml-2 text-xs text-muted-foreground">
                                not connected · add <code>{src.envVar}</code>
                              </span>
                            )}
                            <span className="block text-xs text-muted-foreground">{src.hint}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Sources are searched in this order until there are enough; a business found on two is added once.
                </p>
              </fieldset>

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={callers.length === 0 || markets.length === 0 || (connectedSources.length > 0 && sources.length === 0)}>
                  Find New Prospects
                </Button>
              </div>
            </form>
          ) : null}

          {phase === 'running' || phase === 'done' || phase === 'not_configured' || phase === 'error' ? (
            <div className="mt-6 space-y-4">
              <ol className="space-y-1.5 text-sm" aria-live="polite">
                {messages.map((m, i) => (
                  <li key={`${i}-${m}`} className="flex items-start gap-2">
                    {phase === 'running' && i === messages.length - 1 ? (
                      <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    )}
                    <span>{m}</span>
                  </li>
                ))}
                {phase === 'running' && messages.length === 0 ? (
                  <li className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Starting…
                  </li>
                ) : null}
              </ol>

              {phase === 'done' && summary ? (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <p className="text-2xl font-semibold tabular-nums">
                    {summary.added} new prospect{summary.added === 1 ? '' : 's'} added
                  </p>
                  <p className="mt-1 tabular-nums">{summary.duplicates} duplicates skipped</p>
                  <p className="tabular-nums">{summary.unqualified} unqualified businesses skipped</p>
                  {summary.stopped ? (
                    <p className="mt-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>The search stopped early, but everything it found was kept. {summary.stopped}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}

              {phase === 'not_configured' && missing ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="size-4" aria-hidden="true" /> No business-data source connected
                  </p>
                  <p className="mt-2">
                    Nothing was added — this tool never invents companies. To source real businesses,
                    connect <strong>{missing.provider}</strong>: add the environment variable{' '}
                    <code className="rounded bg-amber-100 px-1">{missing.envVar}</code> in Vercel
                    (Project → Settings → Environment Variables, Production) and in{' '}
                    <code className="rounded bg-amber-100 px-1">.env.local</code>, then redeploy.
                  </p>
                </div>
              ) : null}

              {phase === 'error' && error ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              {phase !== 'running' ? (
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={reset}>
                    Run again
                  </Button>
                  <Dialog.Close asChild>
                    <Button type="button">Done</Button>
                  </Dialog.Close>
                </div>
              ) : null}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
