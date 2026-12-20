import { describe, expect, it } from 'vitest';
import { LENS_LIST, lensTheme, lensCssVars, contrastRatio, hslToRgb } from '@/lib/home/lens-theme';

describe('lens theme (WCAG AA)', () => {
  it('computes contrast correctly for black on white', () => {
    expect(contrastRatio([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 0);
    expect(hslToRgb(0, 0, 100)).toEqual([1, 1, 1]);
  });

  it.each(LENS_LIST.map((d) => [d.slug, d.hue] as const))('%s meets 4.5:1 in light and dark', (_slug, hue) => {
    const t = lensTheme(hue);
    expect(t.light.ratio).toBeGreaterThanOrEqual(4.5);
    expect(t.dark.ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('emits a variable pair per lens', () => {
    const css = lensCssVars();
    for (const d of LENS_LIST) {
      expect(css.light).toContain(`--lens-${d.slug}-fg:`);
      expect(css.dark).toContain(`--lens-${d.slug}-bg:`);
    }
  });
});
