import { describe, expect, it } from 'vitest';
import { CURATED_TAGS, slugify } from '@/lib/tags';

describe('slugify', () => {
  it.each([
    ['Machine Learning', 'machine-learning'],
    ['  Open   Data  ', 'open-data'],
    ['UI/UX', 'ui-ux'],
    ['Café Crème', 'cafe-creme'],
    ['Ñandú', 'nandu'],
    ['C++ & C#', 'c-c'],
    ['---a---', 'a'],
    ['', ''],
    ['!!!', ''],
    ['日本語', ''],
    ['emoji 🚀 tag', 'emoji-tag'],
    ['ＦＵＬＬ ｗｉｄｔｈ', 'full-width'],
  ])('%j -> %j', (input, out) => {
    expect(slugify(input)).toBe(out);
  });

  it('caps length at 60 and does not end with a dash', () => {
    const s = slugify('a'.repeat(59) + ' ' + 'b'.repeat(20));
    expect(s.length).toBeLessThanOrEqual(60);
    expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*-?$/);
  });

  it('only emits [a-z0-9-]', () => {
    expect(slugify('Hello, Wörld! <script>')).toMatch(/^[a-z0-9-]*$/);
  });

  it('curated tag slugs are already canonical and unique', () => {
    const slugs = CURATED_TAGS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of CURATED_TAGS) expect(slugify(t.slug)).toBe(t.slug);
  });
});
