import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { dayBoundsInZone } from '@/lib/calls/metrics';
import { CALL_TZ, dayKey, lastDays } from '@/lib/calls/goals';
import {
  buildCallerFeed,
  weekStartKey,
  type CallerFeed,
  type FeedAttempt,
  type FeedMeeting,
  type FeedPerson,
} from '@/lib/calls/caller-feed';

/**
 * Loads the rows for the cold-calling widget feed and builds it. READ-ONLY:
 * select queries only, through the service role (the feed has no signed-in
 * user; the route checks the path token). Only the columns the counts need
 * are read: never phone numbers, names of prospects, notes or recordings.
 */

const PAGE = 1000;
type Db = ReturnType<typeof createAdminClient>;

async function pageAll<T>(
  run: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await run(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

export async function getCallerFeed(now = new Date(), db: Db = createAdminClient()): Promise<CallerFeed> {
  // Start of this LA week, minus a spare day for DST; buildCallerFeed trims to the exact week.
  const todayKey = dayKey(now, CALL_TZ);
  const daysBack = lastDays(todayKey, 8).indexOf(weekStartKey(todayKey));
  const { start } = dayBoundsInZone(now, CALL_TZ);
  const since = new Date(start.getTime() - ((7 - daysBack) + 1) * 86_400_000).toISOString();

  const [attempts, meetings, peopleRes] = await Promise.all([
    pageAll<FeedAttempt>((from, to) =>
      db
        .from('prospect_call_attempts')
        .select('caller_id, prospect_id, outcome, created_at')
        .gte('created_at', since)
        .not('caller_id', 'is', null)
        .order('created_at', { ascending: true })
        .range(from, to)
    ),
    pageAll<FeedMeeting>((from, to) =>
      db
        .from('prospect_sales_appointments')
        .select('partner_id, created_at')
        .gte('created_at', since)
        .not('partner_id', 'is', null)
        .order('created_at', { ascending: true })
        .range(from, to)
    ),
    db
      .from('profiles')
      .select('id, full_name, role, account_status, deleted_at, daily_call_goal')
      .in('role', ['caller', 'setter', 'admin']),
  ]);
  if (peopleRes.error) throw new Error(peopleRes.error.message);
  const people: FeedPerson[] = (
    (peopleRes.data ?? []) as {
      id: string;
      full_name: string | null;
      role: string;
      account_status: string | null;
      deleted_at: string | null;
      daily_call_goal: number | null;
    }[]
  ).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    role: p.role,
    active: p.account_status === 'active' && !p.deleted_at,
    daily_call_goal: p.daily_call_goal,
  }));

  // lastCallAt for active callers/setters with no call this week: their latest call ever (one row each).
  const calledThisWeek = new Set(attempts.map((a) => a.caller_id));
  const idle = people.filter((p) => p.active && (p.role === 'caller' || p.role === 'setter') && !calledThisWeek.has(p.id));
  const lastCallBefore = new Map<string, string>();
  await Promise.all(
    idle.map(async (p) => {
      const { data } = await db
        .from('prospect_call_attempts')
        .select('created_at')
        .eq('caller_id', p.id)
        .order('created_at', { ascending: false })
        .limit(1);
      const at = (data as { created_at: string }[] | null)?.[0]?.created_at;
      if (at) lastCallBefore.set(p.id, at);
    })
  );

  return buildCallerFeed({ now, attempts, meetings, people, lastCallBefore });
}
