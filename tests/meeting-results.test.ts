import { describe, expect, it } from 'vitest';
import {
  missingResultsMessage,
  needsResult,
  RESULT_GRACE_MS,
  resultCutoff,
  type MeetingForResult,
} from '@/lib/calls/meeting-results';

const now = new Date('2026-12-21T20:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const meeting = (over: Partial<MeetingForResult> = {}): MeetingForResult => ({
  status: 'scheduled',
  scheduled_at: ago(2 * 86_400_000),
  sale_outcome: null,
  ...over,
});

describe('when a sales meeting needs a result', () => {
  it('waits out the grace period after the start time', () => {
    expect(resultCutoff(now)).toBe(ago(RESULT_GRACE_MS));
    expect(needsResult(meeting({ scheduled_at: ago(RESULT_GRACE_MS - 60_000) }), 'partner', now)).toBe(false);
    expect(needsResult(meeting({ scheduled_at: ago(RESULT_GRACE_MS + 60_000) }), 'partner', now)).toBe(true);
    expect(needsResult(meeting({ scheduled_at: new Date(now.getTime() + 86_400_000).toISOString() }), 'admin', now)).toBe(false);
  });

  it('asks the booking partner only about meetings still in an open status', () => {
    for (const status of ['scheduled', 'confirmed', 'rescheduled'] as const)
      expect(needsResult(meeting({ status }), 'partner', now)).toBe(true);
    for (const status of ['completed', 'no_show', 'cancelled'] as const)
      expect(needsResult(meeting({ status }), 'partner', now)).toBe(false);
  });

  it('asks an admin for the sale decision on anything that may have happened', () => {
    expect(needsResult(meeting({ status: 'completed' }), 'admin', now)).toBe(true);
    expect(needsResult(meeting({ status: 'scheduled' }), 'admin', now)).toBe(true);
    expect(needsResult(meeting({ status: 'completed', sale_outcome: 'sold' }), 'admin', now)).toBe(false);
    expect(needsResult(meeting({ status: 'completed', sale_outcome: 'not_sold' }), 'admin', now)).toBe(false);
    expect(needsResult(meeting({ status: 'no_show' }), 'admin', now)).toBe(false);
    expect(needsResult(meeting({ status: 'cancelled' }), 'admin', now)).toBe(false);
  });
});

describe('the reminder banner', () => {
  it('says nothing when there is nothing to log', () => {
    expect(missingResultsMessage(0, 'admin')).toBeNull();
    expect(missingResultsMessage(-1, 'partner')).toBeNull();
  });

  it('counts the meetings, singular and plural', () => {
    expect(missingResultsMessage(1, 'partner')!.title).toBe('1 past sales meeting has no result');
    expect(missingResultsMessage(23, 'admin')!.title).toBe('23 past sales meetings have no result');
  });

  it('asks each viewer for the result they can record', () => {
    expect(missingResultsMessage(2, 'admin')!.detail).toMatch(/Sold, Not sold/);
    expect(missingResultsMessage(2, 'partner')!.detail).toMatch(/Completed or No-show/);
  });
});
