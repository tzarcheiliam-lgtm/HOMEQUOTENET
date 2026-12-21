/**
 * How a caller's "Call" buttons dial: the device's phone app (`tel:`), or FaceTime Audio
 * (`facetime-audio://`), which places the call from the caller's own Apple ID on their Mac or
 * iPhone. FaceTime Audio only reaches people on Apple devices; Android numbers fail to connect.
 * Each caller picks per device (stored in localStorage by components/calls/dial-mode.tsx).
 */
export type DialMode = 'phone' | 'facetime';

export const DIAL_MODE_KEY = 'hq-dial-mode';

export function parseDialMode(v: string | null | undefined): DialMode {
  return v === 'facetime' ? 'facetime' : 'phone';
}

/** Rewrites a `tel:` href (from telHref) for the chosen mode. Null stays null. */
export function dialHref(tel: string | null, mode: DialMode): string | null {
  if (!tel) return null;
  if (mode !== 'facetime') return tel;
  const number = tel.replace(/^tel:/i, '');
  return /^\+?\d{6,15}$/.test(number) ? `facetime-audio://${number}` : tel;
}
