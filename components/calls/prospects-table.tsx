'use client';

import { useActionState, useEffect, useState } from 'react';
import Link from 'next/link';
import { Phone, ExternalLink, PhoneOff, AlarmClock } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/toaster';
import { bulkProspects, type BulkState } from '@/lib/actions/prospects';
import { isDialable } from '@/lib/calls/rules';
import type { ProspectListRow, CallerOption } from '@/lib/data/prospects';
import { DispositionBadge } from './disposition-badge';
import { ProspectCards } from './prospect-cards';
import { fmtDateTime, fmtPhone, fmtRelative, isDue, siteHref, siteLabel, telHref } from './format';
import { DialLink } from './dial-mode';

/**
 * The calling list. Dense on purpose — a caller works down it — but the
 * columns are the ones that matter mid-call: who, number, where, what they
 * do, where things stand, and when they are next due. Everything else is one
 * click away on the record.
 *
 * A do-not-call prospect renders with no call button and a struck number;
 * the list cannot dial it.
 */
export function ProspectsTable({
  rows,
  callers,
  isAdmin,
  emptyTitle = 'No prospects match this view.',
  emptyHint,
  contextQuery,
  total = rows.length,
  listParams = {},
}: {
  rows: ProspectListRow[];
  callers: CallerOption[];
  isAdmin: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  /** The list's view/filters, carried onto each prospect link so Next stays inside this list. */
  contextQuery?: string;
  /** How many prospects the whole view + filters match (for "select all N matching"). */
  total?: number;
  /** The view + filters, sent with "all matching" so the server selects the same rows. */
  listParams?: Record<string, string | undefined>;
}) {
  const qs = contextQuery ? `?${contextQuery}` : '';
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggle = (id: string) => {
    setAllMatching(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const [allMatching, setAllMatching] = useState(false);
  const allSelected = rows.length > 0 && selected.size === rows.length;
  const toggleAll = () => {
    setAllMatching(false);
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  };
  const clear = () => {
    setAllMatching(false);
    setSelected(new Set());
  };
  // A new page of rows (filters changed, page turned) starts with nothing selected.
  const rowKey = rows.map((r) => r.id).join(',');
  useEffect(() => clear(), [rowKey]);

  if (rows.length === 0) {
    return (
      <Card className="border-dashed px-6 py-14 text-center">
        <p className="font-medium">{emptyTitle}</p>
        {emptyHint ? (
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{emptyHint}</p>
        ) : null}
      </Card>
    );
  }

  const table = (
    <Card className="hidden p-0 lg:block">
      <div className="overflow-x-auto">
        <Table className="min-w-[1040px]">
          <TableHeader>
            <TableRow>
              {isAdmin ? (
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="size-4 accent-primary"
                  />
                </TableHead>
              ) : null}
              <TableHead>Company</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Services</TableHead>
              <TableHead>Reviews</TableHead>
              {isAdmin ? <TableHead>Caller</TableHead> : null}
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Attempts</TableHead>
              <TableHead>Last contact</TableHead>
              <TableHead>Next</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => {
              const dialable = isDialable(p);
              const tel = dialable ? telHref(p.phone) : null;
              const site = siteHref(p.website);
              const dnc = p.disposition === 'do_not_call';
              const due = isDue(p.next_callback_at);
              return (
                <TableRow key={p.id} className={cn(dnc && 'bg-muted/40 text-muted-foreground')}>
                  {isAdmin ? (
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.company_name}`}
                        checked={selected.has(p.id)}
                        onChange={() => toggle(p.id)}
                        className="size-4 accent-primary"
                      />
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <Link
                      href={`/app/calls/${p.id}${qs}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {p.company_name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                      {site ? (
                        <a
                          href={site}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
                        >
                          {siteLabel(p.website)}
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span>No website</span>
                      )}
                      {p.niche || p.category ? <span>&middot; {p.niche ?? p.category}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {dnc ? (
                      <span className="inline-flex items-center gap-1 line-through">
                        <PhoneOff className="size-3.5" aria-hidden="true" />
                        {fmtPhone(p.phone)}
                      </span>
                    ) : (
                      fmtPhone(p.phone)
                    )}
                  </TableCell>
                  <TableCell>
                    <div>{p.city ?? '—'}</div>
                    <div className="text-xs text-muted-foreground">
                      {[p.county, p.service_area].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[220px]">
                    <span className="line-clamp-2 text-xs leading-5">
                      {p.primary_services.length > 0 ? p.primary_services.join(', ') : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {p.rating !== null ? (
                      <>
                        {p.rating.toFixed(1)}
                        <span className="text-xs text-muted-foreground">
                          {' '}
                          ({p.review_count ?? 0})
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  {isAdmin ? (
                    <TableCell className="whitespace-nowrap">
                      {p.assigned_name ?? (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <DispositionBadge value={p.disposition} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.call_attempt_count}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {fmtRelative(p.last_contacted_at)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {p.appointment_at && p.disposition === 'appointment_booked' ? (
                      <span className="text-emerald-700">Appt {fmtDateTime(p.appointment_at)}</span>
                    ) : p.next_callback_at ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          due ? 'font-medium text-amber-700' : 'text-muted-foreground'
                        )}
                      >
                        <AlarmClock className="size-3.5" aria-hidden="true" />
                        {fmtDateTime(p.next_callback_at)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{'—'}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1.5">
                      {tel ? (
                        <DialLink
                          tel={tel}
                          className={cn(buttonVariants({ size: 'sm' }), 'gap-1.5')}
                          aria-label={`Call ${p.company_name}`}
                        >
                          <Phone className="size-3.5" aria-hidden="true" />
                          Call
                        </DialLink>
                      ) : (
                        <Button size="sm" disabled title={dnc ? 'Do not call' : 'No phone number'}>
                          <Phone className="size-3.5" aria-hidden="true" />
                          Call
                        </Button>
                      )}
                      <Link
                        href={`/app/calls/${p.id}${qs}`}
                        className={buttonVariants({ variant: 'outline', size: 'sm' })}
                      >
                        Open
                      </Link>
                      <Link
                        href={`/app/calls/${p.id}${qs}#log`}
                        className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                      >
                        Log call
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );

  const cards = <ProspectCards rows={rows} isAdmin={isAdmin} contextQuery={contextQuery} />;

  if (!isAdmin) {
    return (
      <>
        {cards}
        {table}
      </>
    );
  }

  return (
    <div className="space-y-3 pb-20 lg:pb-24">
      {cards}
      {table}
      {selected.size > 0 ? (
        <BulkBar
          ids={Array.from(selected)}
          allMatching={allMatching}
          canSelectAllMatching={allSelected && total > rows.length}
          total={total}
          onSelectAllMatching={() => setAllMatching(true)}
          onClear={clear}
          callers={callers}
          listParams={listParams}
        />
      ) : null}
    </div>
  );
}

/**
 * Sticky bar for everything selected: assign, unassign, archive (restore in
 * the Archived view) or delete never-called prospects. "Select all N matching"
 * sends the view + filters instead of ids, so the server picks the same rows.
 */
function BulkBar({
  ids,
  allMatching,
  canSelectAllMatching,
  total,
  onSelectAllMatching,
  onClear,
  callers,
  listParams,
}: {
  ids: string[];
  allMatching: boolean;
  canSelectAllMatching: boolean;
  total: number;
  onSelectAllMatching: () => void;
  onClear: () => void;
  callers: CallerOption[];
  listParams: Record<string, string | undefined>;
}) {
  const [state, action, pending] = useActionState<BulkState | undefined, FormData>(bulkProspects, undefined);
  const [assignee, setAssignee] = useState('');
  const archivedView = listParams.view === 'archived';
  const count = allMatching ? total : ids.length;
  useEffect(() => {
    if (!state?.ok) return;
    // The bar closes with the selection, so the result is a toast.
    if (state.message) toast(state.message);
    onClear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const confirmFirst = (text: string) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!window.confirm(text)) e.preventDefault();
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-3 py-3 shadow-lg backdrop-blur max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <form action={action} className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        {allMatching ? (
          <>
            <input type="hidden" name="scope" value="matching" />
            {Object.entries(listParams).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          </>
        ) : (
          ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)
        )}
        <span className="mr-1 text-sm font-medium tabular-nums">
          {count.toLocaleString()} selected
          {allMatching && total > 5000 ? ' (first 5,000)' : ''}
        </span>
        {canSelectAllMatching && !allMatching ? (
          <button type="button" onClick={onSelectAllMatching} className="text-sm text-primary underline-offset-2 hover:underline">
            Select all {total.toLocaleString()} matching
          </button>
        ) : null}
        <button type="button" onClick={onClear} className="text-sm text-muted-foreground hover:text-foreground">
          Clear
        </button>

        <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />

        {!archivedView ? (
          <>
            <Select
              name="assignee"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              className="h-8 w-auto lg:h-8"
              aria-label="Assign to"
            >
              <option value="">Assign to…</option>
              {callers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Button type="submit" name="bulk_action" value="assign" size="sm" disabled={pending || !assignee}>
              Assign
            </Button>
            <Button type="submit" name="bulk_action" value="unassign" size="sm" variant="outline" disabled={pending}>
              Unassign
            </Button>
            <Button
              type="submit"
              name="bulk_action"
              value="archive"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={confirmFirst(`Archive ${count.toLocaleString()} prospects? They leave every call list but stay on record, and you can restore them from Archived.`)}
            >
              Archive
            </Button>
          </>
        ) : (
          <Button type="submit" name="bulk_action" value="restore" size="sm" disabled={pending}>
            Restore
          </Button>
        )}
        <Button
          type="submit"
          name="bulk_action"
          value="delete"
          size="sm"
          variant="outline"
          className="text-destructive hover:text-destructive"
          disabled={pending}
          onClick={confirmFirst(
            `Delete ${count.toLocaleString()} prospects for good? Only ones nobody has called or emailed are deleted; the rest are kept. Deleted businesses can come back in a later Find New Prospects. To just remove them from lists, use Archive.`
          )}
        >
          Delete
        </Button>

        {pending ? <span className="text-sm text-muted-foreground">Working…</span> : null}
        {state && !state.ok && state.message ? (
          <span role="alert" className="text-sm text-destructive">
            {state.message}
          </span>
        ) : null}
      </form>
    </div>
  );
}
