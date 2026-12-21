import type { Metadata } from 'next';
import { MacLine } from './mac-line';

/**
 * The Mac's side of "Call via Mac" (§7). The bridge opens this page in Chrome on the Mac with the
 * call's LiveKit pass in the URL fragment (never sent to the server). It joins the room as the
 * "phone line": FaceTime's sound (routed into a virtual audio device) goes in, the caller's voice
 * goes out to the virtual device FaceTime uses as its microphone.
 */
export const metadata: Metadata = { title: 'Mac phone line', robots: { index: false, follow: false } };

export default function MacLinePage() {
  return <MacLine />;
}
