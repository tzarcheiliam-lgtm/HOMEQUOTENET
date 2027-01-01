import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCallerFeed, firstName, weekStartKey, type FeedAttempt, type FeedPerson } from '@/lib/calls/caller-feed';

vi.mock('server-only', () => ({}));

// Wednesday 2026-12-16, 10:00 in Los Angeles (18:00 UTC).
const NOW = new Date('2026-12-16T18:00:00Z');
const person = (id: string, full_name: string, role = 'caller', extra: Partial<FeedPerson> = {}): FeedPerson => ({
  id, full_name, role, active: true, daily_call_goal: 100, ...extra,
});
let n = 0;
const call = (caller_id: string, created_at: string, outcome: FeedAttempt['outcome'] = 'no_answer', prospect_id = `p${n++}`): FeedAttempt => ({
  caller_id, prospect_id, outcome, created_at,
});

describe('caller stats feed', () => {
  it('counts by the Los Angeles day, not UTC', () => {
    const feed = buildCallerFeed({
      now: NOW,
      people: [person('a', 'Arthur Smith')],
      attempts: [
        call('a', '2026-12-16T07:30:00Z'), // 23:30 LA on the 15th: yesterday
        call('a', '2026-12-16T08:30:00Z'), // 00:30 LA on the 16th: today
      ],
      meetings: [],
    });
    expect(feed.today.calls).toBe(1);
    expect(feed.week.calls).toBe(2);
    expect(feed.callers[0]).toMatchObject({ name: 'Arthur', callsToday: 1, callsWeek: 2 });
  });

  it('starts the week on Monday in LA and ignores last week', () => {
    expect(weekStartKey('2026-12-16')).toBe('2026-12-14'); // Wed → Mon
    expect(weekStartKey('2026-12-14')).toBe('2026-12-14'); // Mon
    expect(weekStartKey('2026-12-20')).toBe('2026-12-14'); // Sun
    const feed = buildCallerFeed({
      now: NOW,
      people: [person('a', 'Arthur')],
      attempts: [call('a', '2026-12-14T08:30:00Z'), call('a', '2026-12-14T07:30:00Z')], // Mon 00:30 LA vs Sun 23:30 LA
      meetings: [],
    });
    expect(feed.week.calls).toBe(1);
  });

  it('counts a connect only when a person answered, and dedupes double saves', () => {
    const feed = buildCallerFeed({
      now: NOW,
      people: [person('a', 'Arthur')],
      attempts: [
        call('a', '2026-12-16T17:00:00Z', 'no_answer', 'x'),
        call('a', '2026-12-16T17:00:20Z', 'spoke_with_dm', 'x'), // same prospect 20 s later: one call, but the connect counts
        call('a', '2026-12-16T17:10:00Z', 'left_voicemail'),
        call('a', '2026-12-16T17:20:00Z', 'gatekeeper'),
        call('a', '2026-12-16T17:30:00Z', 'wrong_number'),
        call('a', '2026-12-16T17:40:00Z', 'not_interested'),
      ],
      meetings: [],
    });
    expect(feed.today.calls).toBe(5);
    expect(feed.today.connects).toBe(3); // spoke with DM, gatekeeper, not interested
    expect(feed.callers[0].connectsToday).toBe(3);
  });

  it('counts appointments by the caller who booked them, on the day they were booked', () => {
    const feed = buildCallerFeed({
      now: NOW,
      people: [person('a', 'Arthur'), person('g', 'Gabriel', 'setter')],
      attempts: [],
      meetings: [
        { partner_id: 'a', created_at: '2026-12-16T17:00:00Z' },
        { partner_id: 'a', created_at: '2026-12-15T17:00:00Z' },
        { partner_id: 'g', created_at: '2026-12-08T17:00:00Z' }, // last week
      ],
    });
    expect(feed.today.appointments).toBe(1);
    expect(feed.week.appointments).toBe(2);
    const arthur = feed.callers.find((c) => c.name === 'Arthur')!;
    expect(arthur).toMatchObject({ appointmentsToday: 1, appointmentsWeek: 2 });
  });

  it('sorts by calls today, caps at 8, lists idle callers at 0, and hides admins who did not call', () => {
    const people = [
      ...Array.from({ length: 10 }, (_, i) => person(`c${i}`, `Caller${i} Last`)),
      person('boss', 'Owner Admin', 'admin'),
      person('gone', 'Former Person', 'caller', { active: false }),
    ];
    const attempts = [
      ...Array.from({ length: 3 }, () => call('c4', '2026-12-16T17:00:00Z')),
      ...Array.from({ length: 5 }, () => call('c7', '2026-12-16T17:00:00Z')),
    ];
    const feed = buildCallerFeed({ now: NOW, people, attempts, meetings: [], lastCallBefore: new Map([['c0', '2026-12-01T20:00:00Z']]) });
    expect(feed.callers).toHaveLength(8);
    expect(feed.callers.slice(0, 2).map((c) => [c.name, c.callsToday])).toEqual([['Caller7', 5], ['Caller4', 3]]);
    expect(feed.callers.some((c) => c.name === 'Owner')).toBe(false);
    expect(feed.callers.some((c) => c.name === 'Former')).toBe(false);
    expect(feed.callers.find((c) => c.name === 'Caller0')?.lastCallAt).toBe('2026-12-01T20:00:00.000Z');
  });

  it('carries aggregates and first names only, and stays far under 10 KB', () => {
    const people = Array.from({ length: 12 }, (_, i) => person(`c${i}`, `Averyveryveryverylongfirstname${i} Surname`));
    const attempts = people.flatMap((p) => Array.from({ length: 150 }, (_, j) => call(p.id, `2026-12-16T${String(8 + (j % 9)).padStart(2, '0')}:00:00Z`)));
    const feed = buildCallerFeed({ now: NOW, people, attempts, meetings: [] });
    const json = JSON.stringify(feed);
    expect(new TextEncoder().encode(json).length).toBeLessThan(10_000);
    expect(Object.keys(feed).sort()).toEqual(['at', 'callers', 'goalCallsPerCallerPerDay', 'today', 'week']);
    expect(Object.keys(feed.callers[0]).sort()).toEqual(['appointmentsToday', 'appointmentsWeek', 'callsToday', 'callsWeek', 'connectsToday', 'lastCallAt', 'name']);
    expect(json).not.toMatch(/Surname|@|p\d+|\+1\d{10}/);
  });

  it('uses the goal most active callers have', () => {
    const feed = buildCallerFeed({
      now: NOW,
      people: [person('a', 'A', 'caller', { daily_call_goal: 150 }), person('b', 'B', 'caller', { daily_call_goal: 150 }), person('c', 'C', 'setter', { daily_call_goal: 80 })],
      attempts: [],
      meetings: [],
    });
    expect(feed.goalCallsPerCallerPerDay).toBe(150);
  });

  it('never shows an email as a name', () => {
    expect(firstName('dana@example.com')).toBe('Caller');
    expect(firstName(null)).toBe('Caller');
    expect(firstName('  Gabriel   Ortiz ')).toBe('Gabriel');
  });
});

describe('GET /api/calls/stats-feed/<token>', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  const load = async () => {
    vi.doMock('@/lib/data/caller-feed', () => ({
      getCallerFeed: async () => ({ at: 'x', today: { calls: 1, connects: 0, appointments: 0 }, week: { calls: 1, connects: 0, appointments: 0 }, callers: [], goalCallsPerCallerPerDay: 100 }),
    }));
    return import('@/app/api/calls/stats-feed/[token]/route');
  };
  const get = async (mod: Awaited<ReturnType<typeof load>>, token: string) =>
    mod.GET(new Request(`https://x.test/api/calls/stats-feed/${token}`), { params: Promise.resolve({ token }) });

  it('answers 404 for a wrong token or when none is configured', async () => {
    const mod = await load();
    expect((await get(mod, 'anything-at-all-long-enough')).status).toBe(404);
    vi.stubEnv('CALLER_STATS_FEED_TOKEN', 'correct-token-correct-token-1234');
    expect((await get(mod, 'correct-token-correct-token-1235')).status).toBe(404);
  });

  it('serves JSON cached for 60 seconds for the right token', async () => {
    vi.stubEnv('CALLER_STATS_FEED_TOKEN', 'correct-token-correct-token-1234');
    const mod = await load();
    const res = await get(mod, 'correct-token-correct-token-1234');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=60');
    expect((await res.json()).goalCallsPerCallerPerDay).toBe(100);
  });
});
