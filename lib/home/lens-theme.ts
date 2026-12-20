// Accessible badge colours for every lens, derived from the hue in lib/disciplines.ts.
// Light: dark tinted text on a pale tint. Dark: pale text on a deep tint.
// The lightness of the text colour is nudged until WCAG AA (4.5:1) holds for
// every hue; tests/home-lens-theme.test.ts verifies all lenses in both themes.
import { DISCIPLINES, GENERAL_LENS } from '@/lib/disciplines';

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type LensColors = { fg: string; bg: string; ratio: number };
export type LensTheme = { light: LensColors; dark: LensColors };

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

export function lensTheme(hue: number): LensTheme {
  const lightBg = { s: 70, l: 94 };
  let lightL = 32;
  while (lightL > 8 && contrastRatio(hslToRgb(hue, 55, lightL), hslToRgb(hue, lightBg.s, lightBg.l)) < 4.8) lightL -= 1;
  const darkBg = { s: 40, l: 18 };
  let darkL = 80;
  while (darkL < 96 && contrastRatio(hslToRgb(hue, 70, darkL), hslToRgb(hue, darkBg.s, darkBg.l)) < 4.8) darkL += 1;
  return {
    light: {
      fg: hsl(hue, 55, lightL),
      bg: hsl(hue, lightBg.s, lightBg.l),
      ratio: contrastRatio(hslToRgb(hue, 55, lightL), hslToRgb(hue, lightBg.s, lightBg.l)),
    },
    dark: {
      fg: hsl(hue, 70, darkL),
      bg: hsl(hue, darkBg.s, darkBg.l),
      ratio: contrastRatio(hslToRgb(hue, 70, darkL), hslToRgb(hue, darkBg.s, darkBg.l)),
    },
  };
}

export const LENS_LIST = [...DISCIPLINES, GENERAL_LENS];

/** CSS custom properties for every lens (used to generate the block in app/globals.css). */
export function lensCssVars(): { light: string; dark: string } {
  const light: string[] = [];
  const dark: string[] = [];
  for (const d of LENS_LIST) {
    const t = lensTheme(d.hue);
    light.push(`  --lens-${d.slug}-fg: ${t.light.fg};`, `  --lens-${d.slug}-bg: ${t.light.bg};`);
    dark.push(`  --lens-${d.slug}-fg: ${t.dark.fg};`, `  --lens-${d.slug}-bg: ${t.dark.bg};`);
  }
  return { light: light.join('\n'), dark: dark.join('\n') };
}
