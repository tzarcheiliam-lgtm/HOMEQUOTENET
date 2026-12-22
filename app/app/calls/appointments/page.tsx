import Link from 'next/link';
import { CalendarCheck, CalendarDays, List } from 'lucide-react';
import { requireCallWorkspace } from '@/lib/auth';
import { countMeetingsNeedingResult, listCalendarAdds, listPartners, listSalesAppointments } from '@/lib/data/prospects';
import { MissingResultsBanner } from '@/components/calls/missing-results-banner';
import { siteUrl } from '@/lib/calendar/config';
import { googleCalendarUrl, googleDayUrl, salesMeetingEvent } from '@/lib/calls/calendar-links';
import { AddToCalendar, type AddToCalendarProps } from '@/components/calls/add-to-calendar';
import { SALES_APPOINTMENT_STATUSES } from '@/lib/calls/constants';
import { Button, buttonVariants } from '@/components/ui/button';
import { MobileCard } from '@/components/mobile/mobile-card';
import { Phone, Video } from 'lucide-react';
import { CopyGuestLink } from '@/components/video/copy-guest-link';
import { videoLinksFor } from '@/lib/video/rooms.server';
import { callSummaries } from '@/lib/video/events.server';
import { VideoCallHistory } from '@/components/video/call-history';
import { recordingsFor } from '@/lib/data/recordings';
import { WatchRecordingLink } from '@/components/recordings/watch-recording-link';
import { LATE_MS, ownMeetingLink } from '@/lib/video/links';
import { cn } from '@/lib/utils';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CallsSubnav } from '@/components/calls/calls-subnav';
import { SalesAppointmentBadge } from '@/components/calls/disposition-badge';
import { AppointmentStatusControl } from '@/components/calls/appointment-status-control';
import { EditAppointment } from '@/components/calls/edit-appointment';
import { fmtDateTime, fmtPhone, telHref } from '@/components/calls/format';
import { CreditControl, SaleBadge, SaleOutcomeControl } from '@/components/calls/sale-outcome-control';
import { reminderChip, type ReminderChip } from '@/lib/sms/reminder-status';
import { createClient } from '@/lib/supabase/server';
import { AppointmentsCalendar, type CalendarItem } from '@/components/calls/appointments-calendar';
import { gridRange, monthFrom, monthGrid, shiftMonth } from '@/lib/calls/calendar-grid';
import { dayKey } from '@/lib/calls/goals';
import type { SalesAppointmentStatus } from '@/lib/types';

export const metadata = { title: 'Sales appointments · HomeQuote Network' };

function first(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== '' ? s : undefined;
}

/**
 * Sales calls booked WITH contractor prospects. These are not the homeowner
 * appointments HomeQuote sells to contractors — those live at /app/appointments.
 */
export default async function SalesAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireCallWorkspace();
  const isAdmin = me.role === 'admin';
  const sp = await searchParams;
  const partner = isAdmin ? first(sp.partner) : undefined;
  const status = first(sp.status) as SalesAppointmentStatus | undefined;
  const when = first(sp.when) ?? 'upcoming';
  const calendar = first(sp.view) === 'calendar';
  const month = monthFrom(first(sp.month));
  const grid = calendar ? monthGrid(month) : [];
  /** This page's URL with the current filters, changed as given (undefined drops a key). */
  const hrefWith = (changes: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const base: Record<string, string | undefined> = { partner, status, when: calendar ? undefined : first(sp.when), view: calendar ? 'calendar' : undefined, month: first(sp.month) };
    for (const [k, v] of Object.entries({ ...base, ...changes })) if (v) q.set(k, v);
    const qs = q.toString();
    return `/app/calls/appointments${qs ? `?${qs}` : ''}`;
  };

  const partners = await listPartners();
  const rateOf = new Map(partners.map((p) => [p.id, p.payPerSale]));
  const viewer = isAdmin ? 'admin' : 'partner';
  const needsResult = !calendar && when === 'decide' ? viewer : undefined;
  const [rows, missingResults] = await Promise.all([
    listSalesAppointments(
      partners,
      calendar
        ? { partner, status, ...gridRange(grid) }
        : { partner, status, upcoming: when === 'upcoming', needsResult }
    ),
    countMeetingsNeedingResult(me),
  ]);
  const adds = await listCalendarAdds(rows.map((r) => r.id));
  // Reminder texts (admins can read them; RLS returns nothing for callers, or before migration 0068).
  // Who joined each video meeting and for how long (§52; empty before migration 0076).
  const videoIds = rows.filter((r) => r.appointment_type === 'video').map((r) => r.id);
  const videoHistory = await callSummaries(await createClient(), 'sales_appointment', videoIds);
  // Recordings of those calls the user may watch (§51; admins + whoever recorded).
  const recordings = await recordingsFor(await createClient(), 'sales_appointment', videoIds);
  const chips = new Map<string, ReminderChip>();
  if (rows.length) {
    const { data: rem } = await (await createClient()).from('sms_reminders').select('ref_id,step,status,anchor_at,created_at').eq('kind', 'sales_meeting').in('ref_id', rows.map((r) => r.id));
    for (const a of rows) {
      const mine = (rem ?? []).filter((r) => r.ref_id === a.id && new Date(r.anchor_at as string).getTime() === new Date(a.scheduled_at).getTime());
      const chip = reminderChip(mine as { step: string; status: string; created_at: string }[], a.confirmed_at);
      if (chip) chips.set(a.id, chip);
    }
  }
  const chipEl = (id: string) => { const c = chips.get(id); return c ? <span className={cn('mt-1 inline-block rounded-full border px-2 py-0.5 text-xs', c.tone === 'good' ? 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300' : c.tone === 'warn' ? 'border-amber-500/60 text-amber-700 dark:text-amber-300' : 'text-muted-foreground')}>{c.label}</span> : null; };
  const site = siteUrl();
  const nowMs = Date.now();
  /** Join / guest links for a video meeting that runs in a HomeQuote room (still upcoming or under way). */
  const videoOf = (a: (typeof rows)[number]) =>
    videoLinksFor('sales_appointment', a.id, {
      meetingType: a.appointment_type,
      ownLink: ownMeetingLink(a.contact_info),
      live: ['scheduled', 'confirmed', 'rescheduled'].includes(a.status) && Date.parse(a.scheduled_at) + 30 * 60_000 + LATE_MS > nowMs,
    }, site);
  /** The rep's absolute join link, for the event they add to their own calendar. */
  const hostVideoUrl = (a: (typeof rows)[number]) => {
    const v = videoLinksFor('sales_appointment', a.id, { meetingType: a.appointment_type, ownLink: ownMeetingLink(a.contact_info), live: true }, site);
    return v ? `${site}${v.hostHref}` : null;
  };
  const videoButtons = (a: (typeof rows)[number], compact = false) => {
    const v = videoOf(a);
    const h = videoHistory.get(a.id);
    const rec = recordings.get(a.id);
    if (!v) {
      if (!h && !rec) return null;
      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {h ? <VideoCallHistory summary={h} timeZone={a.time_zone} noShow={a.status === 'no_show'} /> : null}
          <WatchRecordingLink rec={rec} />
        </div>
      );
    }
    return (
      <div className={cn('flex flex-wrap items-center gap-2', compact && '[&_a]:h-7 [&_a]:px-2 [&_a]:text-xs [&_button]:h-7 [&_button]:px-2 [&_button]:text-xs')}>
        <Link href={v.hostHref} className={cn(buttonVariants({ size: 'sm' }), 'gap-1.5')}>
          <Video className="size-4" aria-hidden="true" />
          Join video call
        </Link>
        {v.guestUrl ? <CopyGuestLink url={v.guestUrl} tone="light" /> : null}
        {h ? <VideoCallHistory summary={h} timeZone={a.time_zone} noShow={a.status === 'no_show'} /> : null}
        <WatchRecordingLink rec={rec} />
      </div>
    );
  };
  const calendarOf = (a: (typeof rows)[number]): AddToCalendarProps => {
    const added = adds.get(a.id) ?? { google: null, apple: null };
    const event = salesMeetingEvent(
      {
        id: a.id,
        prospectId: a.prospect_id,
        companyName: a.company_name,
        decisionMakerName: a.decision_maker_name,
        phone: a.phone,
        scheduledAt: a.scheduled_at,
        timeZone: a.time_zone,
        appointmentType: a.appointment_type,
        contactInfo: a.contact_info,
        notes: a.notes,
        videoUrl: hostVideoUrl(a),
      },
      site
    );
    return {
      id: a.id,
      scheduledAt: a.scheduled_at,
      cancelled: a.status === 'cancelled',
      past: event.endMs < nowMs,
      googleAddUrl: googleCalendarUrl(event, a.time_zone),
      googleAddedDayUrl: added.google ? googleDayUrl(added.google, a.time_zone) : null,
      icsUrl: `/api/calls/appointments/${a.id}/ics`,
      added,
    };
  };
  const calendarItems: CalendarItem[] = calendar
    ? rows.map((a) => ({
        id: a.id,
        scheduled_at: a.scheduled_at,
        timeZone: a.time_zone,
        status: a.status,
        company: a.company_name,
        prospectHref: `/app/calls/${a.prospect_id}`,
        decisionMaker: a.decision_maker_name,
        type: a.appointment_type,
        phone: a.phone,
        tel: telHref(a.phone),
        contactInfo: a.contact_info,
        notes: a.notes,
        partnerName: a.partner_name,
        calendar: calendarOf(a),
      }))
    : [];
  const payOf = (a: (typeof rows)[number]) =>
    a.setter_pay_amount === null || a.setter_pay_amount === undefined ? null : Number(a.setter_pay_amount);

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Sales appointments"
        description={
          isAdmin
            ? 'Calls booked with contractor prospects. Mark each one Sold or Not sold after the meeting — Sold takes the contractor’s monthly payment: the setter earns 15% of month one then 10% monthly ($2,500+), or 10% then 7% (under), until they cancel.'
            : 'Calls booked with contractor prospects. Confirm them the day before; mark the result afterwards. You earn when one sells.'
        }
      >
        {/* List | Calendar */}
        <div role="group" aria-label="View" className="inline-flex rounded-lg border bg-muted/50 p-0.5">
          {[
            { key: 'list', label: 'List', icon: List, href: hrefWith({ view: undefined, month: undefined }), on: !calendar },
            { key: 'calendar', label: 'Calendar', icon: CalendarDays, href: hrefWith({ view: 'calendar', when: undefined }), on: calendar },
          ].map((v) => (
            <Link
              key={v.key}
              href={v.href}
              aria-current={v.on ? 'page' : undefined}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                v.on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <v.icon className="size-4" aria-hidden="true" />
              {v.label}
            </Link>
          ))}
        </div>
        {isAdmin ? (
          <Link href="/app/calls/payouts" className={buttonVariants({ variant: 'outline' })}>
            Payouts
          </Link>
        ) : null}
      </PageHeader>
      <CallsSubnav />

      {needsResult ? null : <MissingResultsBanner count={missingResults} viewer={viewer} />}

      <Card className="p-3">
        <form method="get" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {isAdmin ? (
            <Select name="partner" defaultValue={partner ?? ''} aria-label="Partner" className="col-span-2 sm:col-span-1 sm:w-auto">
              <option value="">All partners</option>
              {partners.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Select name="status" defaultValue={status ?? ''} aria-label="Status" className="sm:w-auto">
            <option value="">All statuses</option>
            {SALES_APPOINTMENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          {calendar ? (
            <>
              <input type="hidden" name="view" value="calendar" />
              <input type="hidden" name="month" value={month} />
            </>
          ) : (
            <Select name="when" defaultValue={when} aria-label="When" className="sm:w-auto">
              <option value="upcoming">Upcoming</option>
              <option value="all">All dates</option>
              <option value="decide">Needs a result</option>
            </Select>
          )}
          <Button type="submit" size="sm" className="col-span-2 sm:col-span-1">
            Apply
          </Button>
        </form>
      </Card>

      {calendar ? (
        <AppointmentsCalendar
          month={month}
          todayKey={dayKey(new Date())}
          prevHref={hrefWith({ month: shiftMonth(month, -1) })}
          nextHref={hrefWith({ month: shiftMonth(month, 1) })}
          todayHref={hrefWith({ month: undefined })}
          items={calendarItems}
          showPartner={isAdmin}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No sales appointments"
          description="Log a call with the outcome “Appointment booked” and it will appear here."
        />
      ) : (
        <>
        <ul className="space-y-3 lg:hidden">
          {rows.map((a) => {
            const tel = telHref(a.phone);
            return (
              <li key={a.id}>
                <MobileCard className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold leading-tight tabular-nums">
                        {fmtDateTime(a.scheduled_at, a.time_zone)}
                      </p>
                      <Link
                        href={`/app/calls/${a.prospect_id}`}
                        className="mt-1 block truncate text-base font-medium hover:underline"
                      >
                        {a.company_name}
                      </Link>
                    </div>
                    <div className="flex flex-col items-end"><SalesAppointmentBadge value={a.status} />{chipEl(a.id)}</div>
                  </div>
                  <dl className="space-y-0.5 text-sm">
                    {a.decision_maker_name ? (
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted-foreground">Decision maker</dt>
                        <dd className="text-right">{a.decision_maker_name}</dd>
                      </div>
                    ) : null}
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Type</dt>
                      <dd className="text-right capitalize">
                        {(a.appointment_type ?? '—').replace('_', ' ')}
                        {a.contact_info ? (
                          <span className="block text-xs normal-case text-muted-foreground">
                            {a.contact_info}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    {isAdmin && a.partner_name ? (
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted-foreground">Partner</dt>
                        <dd className="text-right">{a.partner_name}</dd>
                      </div>
                    ) : null}
                    {a.confirmed_at ? (
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted-foreground">Confirmed</dt>
                        <dd className="text-right">{fmtDateTime(a.confirmed_at)}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {a.notes ? (
                    <p className="line-clamp-3 text-sm text-muted-foreground">{a.notes}</p>
                  ) : null}
                  <div className="flex items-center gap-2 border-t pt-3">
                    {tel ? (
                      <a
                        href={tel}
                        aria-label={`Call ${a.company_name}`}
                        className={cn(buttonVariants(), 'shrink-0 gap-2')}
                      >
                        <Phone className="size-4" aria-hidden="true" />
                        Call
                      </a>
                    ) : null}
                    {(isAdmin || a.partner_id === me.id) && ['scheduled', 'confirmed', 'rescheduled'].includes(a.status) ? <EditAppointment meeting={{ id: a.id, company: a.company_name, scheduledAt: a.scheduled_at, timeZone: a.time_zone, appointmentType: a.appointment_type, contactInfo: a.contact_info, decisionMakerName: a.decision_maker_name, notes: a.notes }} /> : null}
                    <AppointmentStatusControl id={a.id} status={a.status} />
                  </div>
                  {videoButtons(a)}
                  <AddToCalendar {...calendarOf(a)} />
                  {isAdmin ? (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Sale</p>
                      <SaleOutcomeControl
                        id={a.id}
                        outcome={a.sale_outcome ?? null}
                        pay={payOf(a)}
                        monthlyFee={a.monthly_fee == null ? null : Number(a.monthly_fee)}
                        churned={!!a.churned_at}
                        recap={a.meeting_recap ?? null}
                      />
                      <CreditControl id={a.id} partnerId={a.partner_id} partners={partners} />
                    </div>
                  ) : a.sale_outcome ? (
                    <div className="border-t pt-3">
                      <SaleBadge outcome={a.sale_outcome} pay={payOf(a)} />
                    </div>
                  ) : null}
                </MobileCard>
              </li>
            );
          })}
        </ul>
        <Card className="hidden p-0 lg:block">
          <div className="overflow-x-auto">
            <Table className={isAdmin ? 'min-w-[1280px]' : 'min-w-[1040px]'}>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Decision maker</TableHead>
                  {isAdmin ? <TableHead>Partner</TableHead> : null}
                  <TableHead>Type / contact</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Sale</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="text-right">Update</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {fmtDateTime(a.scheduled_at, a.time_zone)}
                      <span className="block text-xs text-muted-foreground">{a.time_zone}</span>
                      <div className="mt-1.5 [&>div]:flex-col [&>div]:items-start [&_a]:h-7 [&_a]:px-2 [&_a]:text-xs">
                        <AddToCalendar {...calendarOf(a)} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link href={`/app/calls/${a.prospect_id}`} className="font-medium hover:underline">
                        {a.company_name}
                      </Link>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {fmtPhone(a.phone)}
                      </span>
                    </TableCell>
                    <TableCell>{a.decision_maker_name ?? '—'}</TableCell>
                    {isAdmin ? (
                      <TableCell>
                        <CreditControl id={a.id} partnerId={a.partner_id} partners={partners} />
                      </TableCell>
                    ) : null}
                    <TableCell>
                      <span className="capitalize">{(a.appointment_type ?? '—').replace('_', ' ')}</span>
                      {a.contact_info ? (
                        <span className="block text-xs text-muted-foreground">{a.contact_info}</span>
                      ) : null}
                      <div className="mt-1.5">{videoButtons(a, true)}</div>
                    </TableCell>
                    <TableCell>
                      <SalesAppointmentBadge value={a.status} />
                      {chipEl(a.id)}
                      {a.confirmed_at ? (
                        <span className="block text-xs text-muted-foreground">
                          Confirmed {fmtDateTime(a.confirmed_at)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {isAdmin ? (
                        <SaleOutcomeControl
                          id={a.id}
                          outcome={a.sale_outcome ?? null}
                          pay={payOf(a)}
                          monthlyFee={a.monthly_fee == null ? null : Number(a.monthly_fee)}
                          churned={!!a.churned_at}
                          recap={a.meeting_recap ?? null}
                        />
                      ) : (
                        a.sale_outcome ? <SaleBadge outcome={a.sale_outcome} pay={payOf(a)} /> : <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      <span className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {a.notes ?? '—'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {(isAdmin || a.partner_id === me.id) && ['scheduled', 'confirmed', 'rescheduled'].includes(a.status) ? <EditAppointment meeting={{ id: a.id, company: a.company_name, scheduledAt: a.scheduled_at, timeZone: a.time_zone, appointmentType: a.appointment_type, contactInfo: a.contact_info, decisionMakerName: a.decision_maker_name, notes: a.notes }} /> : null}
                        <AppointmentStatusControl id={a.id} status={a.status} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
        </>
      )}
    </div>
  );
}
