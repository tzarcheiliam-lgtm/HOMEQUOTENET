'use client';

import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';
import { Headset, Phone } from 'lucide-react';
import { DIAL_MODE_KEY, dialHref, parseDialMode, type DialMode } from '@/lib/calls/dial-mode';
import { cn } from '@/lib/utils';

const EVENT = 'hq-dial-mode-change';

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === DIAL_MODE_KEY) cb(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, cb);
  };
}
const read = (): DialMode => {
  try { return parseDialMode(window.localStorage.getItem(DIAL_MODE_KEY)); } catch { return 'phone'; }
};

/** This device's dial mode (server render and first paint: phone). */
export function useDialMode(): DialMode {
  return useSyncExternalStore(subscribe, read, () => 'phone');
}

export function setDialMode(mode: DialMode) {
  try { window.localStorage.setItem(DIAL_MODE_KEY, mode); } catch { /* private mode: stays phone */ }
  window.dispatchEvent(new Event(EVENT));
}

/** A `tel:` href rewritten for this device's dial mode. */
export function useDialHref(tel: string | null): string | null {
  return dialHref(tel, useDialMode());
}

/** Drop-in `<a href={tel}>` that dials with the caller's chosen mode. Usable from server components. */
export function DialLink({ tel, ...props }: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { tel: string }) {
  const href = useDialHref(tel) ?? tel;
  return <a href={href} {...props} />;
}

/** Phone / FaceTime Audio switch for the calling workspace. */
export function DialModeToggle({ className }: { className?: string }) {
  const mode = useDialMode();
  const options: { value: DialMode; label: string; icon: typeof Phone; title: string }[] = [
    { value: 'phone', label: 'Phone', icon: Phone, title: 'Call buttons open your phone app' },
    { value: 'facetime', label: 'FaceTime Audio', icon: Headset, title: 'Call buttons start a FaceTime Audio call from this Mac or iPhone (only reaches Apple devices)' },
  ];
  return (
    <div role="radiogroup" aria-label="Dial with" className={cn('flex shrink-0 items-center gap-1 rounded-lg bg-muted p-0.5 text-xs', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={mode === o.value}
          title={o.title}
          onClick={() => setDialMode(o.value)}
          className={cn(
            'flex min-h-8 items-center gap-1.5 rounded-md px-2.5 font-medium transition-colors',
            mode === o.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <o.icon className="size-3.5" aria-hidden="true" />
          {o.label}
        </button>
      ))}
    </div>
  );
}
