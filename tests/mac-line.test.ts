import { describe, expect, it } from 'vitest';
import { canMove, e164, macCallRoom } from '@/lib/calls/mac-line';

describe('Call via Mac rules', () => {
  it('normalises numbers to E.164', () => {
    expect(e164('(805) 555-0100')).toBe('+18055550100');
    expect(e164('1 805 555 0100')).toBe('+18055550100');
    expect(e164('+44 20 7946 0958')).toBe('+442079460958');
    expect(e164('555-0100')).toBeNull();
    expect(e164(null)).toBeNull();
  });

  it('only moves calls forward', () => {
    expect(canMove('queued', 'dialing')).toBe(true);
    expect(canMove('queued', 'cancelled')).toBe(true);
    expect(canMove('dialing', 'live')).toBe(true);
    expect(canMove('live', 'ending')).toBe(true);
    expect(canMove('ending', 'ended')).toBe(true);
    expect(canMove('live', 'queued')).toBe(false);
    expect(canMove('ended', 'live')).toBe(false);
    expect(canMove('cancelled', 'dialing')).toBe(false);
  });

  it('names the room after the call', () => {
    expect(macCallRoom('abc')).toBe('maccall-abc');
  });
});
