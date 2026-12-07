import type { CSSProperties } from 'react';
import type { FunnelSpec } from '@/lib/estimator/funnel/types';

/**
 * The contractor's brand colour (FunnelSpec.theme) as the funnel's CSS variables, for the
 * style of every `.es-fn` root (landing, steps, shared design). Inline variables win over the
 * defaults in funnel.css. No theme: undefined (the funnel's blue).
 */
export function funnelThemeStyle(spec: Pick<FunnelSpec, 'theme'> | null | undefined): CSSProperties | undefined {
  const t = spec?.theme;
  if (!t) return undefined;
  return {
    '--fn-blue': t.accent,
    '--fn-blue-hover': t.accentHover,
    '--fn-blue-press': t.accentPress,
    '--fn-blue-ink': t.accentInk,
    '--fn-focus': t.focus,
  } as CSSProperties;
}
