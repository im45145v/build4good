import { describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup as html } from 'react-dom/server';
import fs from 'node:fs';
import { DISCIPLINES } from '@/lib/disciplines';
import { PROJECT_STATUSES, STATUS_LABELS } from '@/lib/constants';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensDots, LensRing } from '@/components/brand/lens-motifs';
import { Avatar } from '@/components/brand/avatar';
import { StatusPill } from '@/components/ui/chip';
import LegacyForumBadge from '@/components/forum/lens-badge';
import LegacyBuildChip from '@/components/build/lens-chip';
import { LensChip as LegacyAiChip } from '@/components/ai/lens-chip';

const css = fs.readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

describe('design tokens', () => {
  const block = (sel: string) => {
    const start = css.indexOf(`\n${sel} {`);
    return css.slice(start, css.indexOf('\n}', start));
  };
  const names = (b: string) => new Set([...b.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]));

  it('dark mode redefines every colour token that light mode defines', () => {
    const light = names(block(':root'));
    const dark = names(block('.dark'));
    const geometric = new Set(['--radius', '--card-foreground', '--popover-foreground']) // aliases of --foreground;
    const missing = [...light].filter((n) => !dark.has(n) && !geometric.has(n));
    expect(missing).toEqual([]);
  });

  it('keeps a fg/bg token pair for every lens in both themes', () => {
    for (const d of DISCIPLINES) {
      expect(css.match(new RegExp(`--lens-${d.slug}-fg:`, 'g'))?.length).toBe(2);
      expect(css).toContain(`[data-lens="${d.slug}"]`);
    }
  });

  it('gates all motion behind prefers-reduced-motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation-duration: 0\.01ms/);
  });
});

describe('lens motifs', () => {
  it('LensBadge always renders icon + name', () => {
    const out = html(h(LensBadge, { slug: 'legal', size: 'md', variant: 'filled' }));
    expect(out).toContain('<svg');
    expect(out).toContain('Legal');
  });

  it('iconOnly keeps an accessible name', () => {
    expect(html(h(LensBadge, { slug: 'health', iconOnly: true }))).toContain('sr-only">Health &amp; medicine');
  });

  it('LensRing counts unique known lenses and exposes a text alternative', () => {
    const out = html(h(LensRing, { slugs: ['legal', 'legal', 'design', null, undefined] }));
    expect(out).toContain('aria-label="2 of 16 lenses have contributed: Legal, Design"');
    expect(out).toContain('<title>');
    expect(html(h(LensRing, { slugs: [] }))).toContain('No lenses have contributed yet');
  });

  it('LensDots renders nothing for no lenses and collapses overflow', () => {
    expect(html(h(LensDots, { slugs: [] }))).toBe('');
    expect(html(h(LensDots, { slugs: DISCIPLINES.map((d) => d.slug), max: 3 }))).toContain('+13');
  });

  it('legacy lens components are wrappers over the canonical badge', () => {
    const a = html(h(LegacyForumBadge, { slug: 'software' }));
    const b = html(h(LegacyBuildChip, { slug: 'software' }));
    const c = html(h(LegacyAiChip, { discipline: 'software', name: 'Code' }));
    for (const out of [a, b, c]) {
      expect(out).toContain('data-lens="software"');
      expect(out).toContain('Code');
    }
  });
});

describe('avatar', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a1 = html(h(Avatar, { seed: 'ada', name: 'Ada L' }));
    const a2 = html(h(Avatar, { seed: 'ada', name: 'Ada L' }));
    const b = html(h(Avatar, { seed: 'kwame', name: 'Kwame A' }));
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    expect(a1).toContain('AL');
  });

  it('draws a lens ring only when a lens is given', () => {
    expect(html(h(Avatar, { seed: 'x', lens: 'legal' }))).toContain('hsl(262 62% 52%)');
    expect(html(h(Avatar, { seed: 'x' }))).not.toContain('hsl(262 62% 52%)');
  });
});

describe('status pill', () => {
  it('renders a label and an icon for every project status', () => {
    for (const s of PROJECT_STATUSES) {
      const out = html(h(StatusPill, { status: s }));
      expect(out).toContain(STATUS_LABELS[s]);
      expect(out).toContain('<svg');
    }
  });
  it('falls back gracefully for unknown statuses', () => {
    expect(html(h(StatusPill, { status: 'weird' }))).toContain('weird');
  });
});
