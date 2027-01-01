'use client';

import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/**
 * Text with dollar figures ("Starting from $362,000", "$4,027") that count up
 * to their value once, on mount, over about 0.9 s. The server render and
 * reduced motion show the final text straight away, so nothing reads a
 * wrong number for long and tests / no-JS see the real figure.
 */
export function CountUp({ text, from = 0.82, duration = 0.9 }: { text: string; from?: number; duration?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(text);
  useEffect(() => {
    const figures = [...text.matchAll(/\$([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    if (reduce || figures.length === 0) {
      setShown(text);
      return;
    }
    const render = (t: number) => {
      let i = 0;
      setShown(text.replace(/\$([\d,]+)/g, () => usd(figures[i++] * (from + (1 - from) * t))));
    };
    render(0);
    const controls = animate(0, 1, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: render, onComplete: () => setShown(text) });
    return () => controls.stop();
  }, [text, from, duration, reduce]);
  return <span className="tabular-nums">{shown}</span>;
}
