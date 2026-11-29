'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { Upload, X, Loader2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  callerIdsForSelection,
  type CallerOption,
  type NamedCallerSelection,
} from '@/lib/calls/callers';

/**
 * "Import list": upload a prospect CSV, pick who gets them and how many, and
 * the server dedupes against the whole prospect history and adds them to the
 * call list. Same look and caller choice as Refresh Prospects.
 */

type Phase = 'form' | 'running' | 'done' | 'error';

interface Summary {
  perCaller: { callerId: string; added: number }[];
  added: number;
  duplicatesInFile: number;
  duplicatesInHistory: number;
  noPhone: number;
  leftOver: number;
}

const MAX_BYTES = 4 * 1024 * 1024;

export function ImportListDialog({ assignees }: { assignees: CallerOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('form');
  const [file, setFile] = useState<File | null>(null);
  const [callers, setCallers] = useState<NamedCallerSelection>('both');
  const [perCaller, setPerCaller] = useState(100);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPhase('form');
    setSummary(null);
    setError(null);
  };

  const onOpenChange = (next: boolean) => {
    if (!next && phase === 'running') return; // never close mid-import
    setOpen(next);
    if (!next) {
      reset();
      setFile(null);
    }
  };

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setPhase('running');
    setError(null);
    try {
      if (file.size > MAX_BYTES) {
        throw new Error('That file is over 4 MB. Split it into smaller files and import them one at a time.');
      }
      const callerIds = callerIdsForSelection(assignees, callers);
      const expectedCount = callers === 'both' ? 2 : 1;
      if (callerIds.length !== expectedCount) {
        throw new Error('Liam or Nadav is not available as an active call assignee. Refresh the page and try again.');
      }
      const body = new FormData();
      body.set('file', file);
      body.set('callerIds', JSON.stringify(callerIds));
      body.set('perCaller', String(perCaller));
      const res = await fetch('/api/calls/import', { method: 'POST', body });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `Request failed (${res.status})`);
      setSummary(j as Summary);
      setPhase('done');
      router.refresh(); // the table behind the dialog picks up the new rows
    } catch (err) {
      setError((err as Error).message);
      setPhase('error');
    }
  }

  const nameOf = (id: string) => assignees.find((a) => a.id === id)?.name ?? 'Caller';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>
        <Button variant="outline">
          <Upload className="size-4" aria-hidden="true" />
          Import list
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
                {phase === 'running' ? 'Importing…' : phase === 'done' ? 'List Imported' : 'Import list'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {phase === 'form'
                  ? 'Upload a CSV of companies (company_name and phone at minimum) and add them to the call list.'
                  : phase === 'running'
                    ? 'Checking every company against your prospect history. This can take a minute.'
                    : phase === 'done'
                      ? 'The new prospects are already in the table behind this dialog.'
                      : 'The import stopped before it could finish. Nothing more was added.'}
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
                <Label htmlFor="il-file">1. Choose CSV file</Label>
                <Input
                  id="il-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Up to 4 MB. Columns: company_name, phone, city, county, state, category, niche, notes (website, email
                  and others are optional).
                </p>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">2. Choose caller</legend>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['liam', 'Liam'],
                      ['nadav', 'Nadav'],
                      ['both', 'Both'],
                    ] as const
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
                        callers === value ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent'
                      }`}
                    >
                      <input
                        type="radio"
                        name="il-callers"
                        value={value}
                        checked={callers === value}
                        onChange={() => setCallers(value)}
                        className="sr-only"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-1.5">
                <Label htmlFor="il-count">3. Number of prospects (per caller)</Label>
                <Input
                  id="il-count"
                  type="number"
                  min={1}
                  max={250}
                  value={perCaller}
                  onChange={(e) => setPerCaller(Number(e.target.value) || 0)}
                  required
                  className="w-32"
                />
                <p className="text-xs text-muted-foreground">
                  {callers === 'both'
                    ? `${perCaller} each for Liam and Nadav — no company goes to both.`
                    : `${perCaller} new prospects.`}{' '}
                  Anything already in your prospect history, or without a phone number, is skipped. Rows past this
                  number are left out; import the same file again later to add more.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={!file || perCaller < 1}>
                  Import
                </Button>
              </div>
            </form>
          ) : null}

          {phase === 'running' ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Importing {file?.name}…
            </div>
          ) : null}

          {phase === 'done' || phase === 'error' ? (
            <div className="mt-6 space-y-4">
              {phase === 'done' && summary ? (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <p className="text-2xl font-semibold tabular-nums">
                    {summary.added} new prospect{summary.added === 1 ? '' : 's'} added
                  </p>
                  <ul className="mt-1 tabular-nums">
                    {summary.perCaller.map((c) => (
                      <li key={c.callerId}>
                        {c.added} for {nameOf(c.callerId)}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 tabular-nums">
                    {summary.duplicatesInFile} duplicates skipped in the file · {summary.duplicatesInHistory} already in
                    your history
                  </p>
                  <p className="tabular-nums">{summary.noPhone} skipped for no usable phone number</p>
                  <p className="tabular-nums">
                    {summary.leftOver} left over for next time (import the same file again to add them)
                  </p>
                </div>
              ) : null}

              {phase === 'error' && error ? (
                <p
                  className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  role="alert"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              ) : null}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={reset}>
                  Import another
                </Button>
                <Dialog.Close asChild>
                  <Button type="button">Done</Button>
                </Dialog.Close>
              </div>
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
