import type { SalesAppointmentStatus } from '@/lib/types';

/**
 * When a sales meeting with a contractor "needs a result", defined once for the
 * reminder banner, the "Needs a result" list filter and the setter's queue.
 * Pure; tests/meeting-results.test.ts pins it.
 *
 * Why it exists: on 2026-12-21, 23 of 50 real sales meetings were in the past
 * and still "scheduled", with nobody saying whether they happened. A meeting
 * without a result can't be rebooked, paid or learned from.
 *
 * Two kinds of result, matching who can record them:
 * - the booking partner (caller/setter) marks whether it happened: Completed
 *   or No-show (or Cancelled / Rescheduled). Their reminder: their own past
 *   meetings still in an open status.
 * - an admin records the sale: Sold or Not sold. Their reminder: every past
 *   meeting that wasn't cancelled or a no-show and has no sale outcome yet
 *   (this includes the open-status ones, which an admin can also update).
 */

/** The longest "how it went" note on a sales meeting (the column's check, migration 0083). */
export const MAX_RECAP = 4000;

/** A meeting is due a result this long after its start time. */
export const RESULT_GRACE_MS = 60 * 60_000;

/** Statuses that still say "it hasn't happened yet". */
export const OPEN_MEETING_STATUSES: SalesAppointmentStatus[] = ['scheduled', 'confirmed', 'rescheduled'];

/** Statuses that end a meeting without a sale decision. */
export const DEAD_MEETING_STATUSES: SalesAppointmentStatus[] = ['cancelled', 'no_show'];

export type ResultViewer = 'admin' | 'partner';

export interface MeetingForResult {
  status: SalesAppointmentStatus;
  scheduled_at: string;
  sale_outcome?: 'sold' | 'not_sold' | null;
}

/** Meetings that started before this instant are due a result. */
export function resultCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - RESULT_GRACE_MS).toISOString();
}

export function needsResult(m: MeetingForResult, viewer: ResultViewer, now: Date = new Date()): boolean {
  if (Date.parse(m.scheduled_at) >= Date.parse(resultCutoff(now))) return false;
  if (viewer === 'partner') return OPEN_MEETING_STATUSES.includes(m.status);
  return !DEAD_MEETING_STATUSES.includes(m.status) && (m.sale_outcome ?? null) === null;
}

/** The banner's words for `count` meetings; null when there is nothing to nag about. */
export function missingResultsMessage(
  count: number,
  viewer: ResultViewer
): { title: string; detail: string; action: string } | null {
  if (count <= 0) return null;
  const n = count === 1 ? '1 past sales meeting has' : `${count} past sales meetings have`;
  return viewer === 'admin'
    ? {
        title: `${n} no result`,
        detail: 'Mark each one Sold, Not sold, No-show or Cancelled the same day, then rebook the ones that slipped.',
        action: 'Log results',
      }
    : {
        title: `${n} no result`,
        detail: 'Mark each one Completed or No-show the same day. A meeting with no result can’t sell or pay out.',
        action: 'Mark them',
      };
}

/** Where the banner links: the appointments list filtered to these meetings. */
export const NEEDS_RESULT_HREF = '/app/calls/appointments?when=decide';
