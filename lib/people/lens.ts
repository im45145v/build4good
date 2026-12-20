// Colour tokens for a lens, derived from the single hue in lib/disciplines.ts.
// Matches the recipe documented there: hsl(hue 55% 32%) on hsl(hue 70% 94%) in light mode,
// hsl(hue 70% 80%) on hsl(hue 40% 18%) in dark. Applied through CSS variables so the
// `dark:` variant can swap them without JS.
import type { CSSProperties } from 'react';
import { getDiscipline } from '@/lib/disciplines';

export function lensStyle(slug: string | null | undefined): CSSProperties {
  const { hue } = getDiscipline(slug);
  return {
    '--lens-fg': `hsl(${hue} 55% 32%)`,
    '--lens-bg': `hsl(${hue} 70% 94%)`,
    '--lens-fg-dark': `hsl(${hue} 70% 80%)`,
    '--lens-bg-dark': `hsl(${hue} 40% 18%)`,
  } as CSSProperties;
}
