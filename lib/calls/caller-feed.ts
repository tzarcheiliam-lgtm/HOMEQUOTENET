import type { ProspectDisposition } from '@/lib/types';
import { CALL_TZ, countsAsConversation, dayKey, dedupeEvents, lastDays } from './goals';

/**
 * The read-only stats feed for the cold-calling widget (GET
 * /api/calls/stats-feed/<token>). Pure: the loader in lib/data/caller-feed.ts
 * hands it rows, this decides what counts. Aggregates and first names only.
 *
 * Definitions (all days and weeks in America/Los_Angeles):
 *   calls        = rows in prospect_call_attempts (every logged dial, any outcome),
 *                  with a re-save on the same prospect within 60 s counted once
 *                  (dedupeEvents, the same rule as the in-app goal).
 *   connects     = those calls whose outcome means a person answered
 *                  (countsAsConversation: gatekeeper, spoke with decision-maker,
 *                  callback requested, interested, follow-up, appointment booked,
 *                  not interested, do not call). No answer, voicemail, wrong
 *                  number and duplicate are not connects.
 *   appointments = prospect_sales_appointments the caller booked
 *                  (partner_id = caller), counted on the day they were booked
 *                  (created_at), whatever happened to the meeting later.
 *   week         = Monday 00:00 LA through now.
 */

export const FEED_MAX_CALLERS = 8;

export interface FeedAttempt {
  caller_id: string;
  prospect_id: string;
  outcome: ProspectDisposition;
  created_at: string;
}
export interface FeedMeeting {
  partner_id: string;
  created_at: string;
}
export interface FeedPerson {
  id: string;
  full_name: string | null;
  role: string;
  active: boolean;
  daily_call_goal: number | null;
}

export interface CallerFeed {
  at: string;
  today: { calls: number; connects: number; appointments: number };
  week: { calls: number; connects: number; appointments: number };
  callers: {
    name: string;
    callsToday: number;
    callsWeek: number;
    connectsToday: number;
    appointmentsToday: number;
    appointmentsWeek: number;
    lastCallAt: string | null;
  }[];
  goalCallsPerCallerPerDay: number;
}

/** Monday (LA) of the week `todayKey` falls in, as 'YYYY-MM-DD'. */
export function weekStartKey(todayKey: string): string {
  const dow = new Date(`${todayKey}T00:00:00Z`).getUTCDay();
  return lastDays(todayKey, ((dow + 6) % 7) + 1)[0];
}

/** "Dana Reyes" → "Dana". Never an email or anything else. */
export function firstName(fullName: string | null | undefined): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0];
  return first && !first.includes('@') ? first.slice(0, 24) : 'Caller';
}

export function buildCallerFeed(input: {
  now: Date;
  /** Every attempt since the start of this LA week (more is fine; it is filtered). */
  attempts: FeedAttempt[];
  /** Every caller-booked sales meeting created since the start of this LA week. */
  meetings: FeedMeeting[];
  people: FeedPerson[];
  /** Latest call ever per caller id, for callers with no call this week. */
  lastCallBefore?: Map<string, string>;
}): CallerFeed {
  const todayKey = dayKey(input.now, CALL_TZ);
  const mondayKey = weekStartKey(todayKey);
  const inWeek = (iso: string) => {
    const k = dayKey(iso, CALL_TZ);
    return k >= mondayKey && k <= todayKey;
  };

  const attempts = input.attempts.filter((a) => inWeek(a.created_at));
  const meetings = input.meetings.filter((m) => inWeek(m.created_at));

  type Row = { calls: FeedAttempt[]; connects: FeedAttempt[]; meetings: FeedMeeting[] };
  const byCaller = new Map<string, Row>();
  const row = (id: string) => {
    let r = byCaller.get(id);
    if (!r) byCaller.set(id, (r = { calls: [], connects: [], meetings: [] }));
    return r;
  };
  const raw = new Map<string, FeedAttempt[]>();
  for (const a of attempts) raw.set(a.caller_id, [...(raw.get(a.caller_id) ?? []), a]);
  for (const [id, list] of raw) {
    const asEvents = list.map((a) => ({ ...a, at: a.created_at, key: a.prospect_id }));
    row(id).calls = dedupeEvents(asEvents);
    // Connects deduped on their own, so a no-answer then a real conversation seconds later still counts the conversation.
    row(id).connects = dedupeEvents(asEvents.filter((a) => countsAsConversation({ outcome: a.outcome })));
  }
  for (const m of meetings) row(m.partner_id).meetings.push(m);

  const isToday = (iso: string) => dayKey(iso, CALL_TZ) === todayKey;
  const sum = (pick: (r: Row) => number) => [...byCaller.values()].reduce((n, r) => n + pick(r), 0);

  const peopleById = new Map(input.people.map((p) => [p.id, p]));
  // Who is listed: anyone who called or booked this week, plus active callers and setters (so a new caller shows at 0).
  const ids = new Set<string>([...byCaller.keys()]);
  for (const p of input.people) if (p.active && (p.role === 'caller' || p.role === 'setter')) ids.add(p.id);

  const callers = [...ids]
    .map((id) => {
      const r = byCaller.get(id) ?? { calls: [], connects: [], meetings: [] };
      const latestThisWeek = r.calls.reduce<string | null>((m, a) => (!m || a.created_at > m ? a.created_at : m), null);
      const last = latestThisWeek ?? input.lastCallBefore?.get(id) ?? null;
      return {
        name: firstName(peopleById.get(id)?.full_name),
        callsToday: r.calls.filter((a) => isToday(a.created_at)).length,
        callsWeek: r.calls.length,
        connectsToday: r.connects.filter((a) => isToday(a.created_at)).length,
        appointmentsToday: r.meetings.filter((m) => isToday(m.created_at)).length,
        appointmentsWeek: r.meetings.length,
        lastCallAt: last ? new Date(last).toISOString() : null,
      };
    })
    .sort((a, b) => b.callsToday - a.callsToday || b.callsWeek - a.callsWeek || a.name.localeCompare(b.name))
    .slice(0, FEED_MAX_CALLERS);

  // The goal most of the active callers and setters have (each person's is set on /app/team); 100 if none.
  const goals = input.people
    .filter((p) => p.active && (p.role === 'caller' || p.role === 'setter') && p.daily_call_goal)
    .map((p) => p.daily_call_goal as number);
  const counts = new Map<number, number>();
  for (const g of goals) counts.set(g, (counts.get(g) ?? 0) + 1);
  const goal = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 100;

  return {
    at: input.now.toISOString(),
    today: {
      calls: sum((r) => r.calls.filter((a) => isToday(a.created_at)).length),
      connects: sum((r) => r.connects.filter((a) => isToday(a.created_at)).length),
      appointments: sum((r) => r.meetings.filter((m) => isToday(m.created_at)).length),
    },
    week: {
      calls: sum((r) => r.calls.length),
      connects: sum((r) => r.connects.length),
      appointments: sum((r) => r.meetings.length),
    },
    callers,
    goalCallsPerCallerPerDay: goal,
  };
}
