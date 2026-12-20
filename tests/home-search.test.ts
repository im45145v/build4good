import { describe, expect, it } from 'vitest';
import { groupHits, highlightSegments, hitHref, normalizeQuery, parseSearchInput, searchHref } from '@/lib/home/search';

describe('search query parsing', () => {
  it('normalises whitespace, control chars and length', () => {
    expect(normalizeQuery('  hello \n\t world  ')).toBe('hello world');
    expect(normalizeQuery(['a', 'b'])).toBe('a');
    expect(normalizeQuery(undefined)).toBe('');
    expect(normalizeQuery('x'.repeat(500))).toHaveLength(200);
  });

  it('defaults to the grouped view and clamps paging', () => {
    const all = parseSearchInput({ q: 'tide', page: '9' });
    expect(all).toMatchObject({ kind: 'all', page: 1, offset: 0, limit: 40, kinds: null });
    const p = parseSearchInput({ q: 'tide', kind: 'thread', page: '3' });
    expect(p).toMatchObject({ kind: 'thread', page: 3, offset: 40, limit: 20, kinds: ['thread'] });
    expect(parseSearchInput({ q: 'a', kind: 'thread', page: '999' }).page).toBe(10);
    expect(parseSearchInput({ q: 'a', kind: 'thread', page: '-4' }).page).toBe(1);
    expect(parseSearchInput({ q: 'a', kind: 'hacker' }).kind).toBe('all');
  });

  it('builds stable hrefs', () => {
    expect(searchHref('a b')).toBe('/search?q=a+b');
    expect(searchHref('a', 'person', 2)).toBe('/search?q=a&kind=person&page=2');
    expect(searchHref('')).toBe('/search');
  });
});

describe('highlight segments', () => {
  it('splits ts_headline markers into safe segments', () => {
    expect(highlightSegments('a <b>match</b> here')).toEqual([
      { text: 'a ', mark: false },
      { text: 'match', mark: true },
      { text: ' here', mark: false },
    ]);
  });
  it('never emits html: other tags stay literal text', () => {
    const segs = highlightSegments('<script>x</script> <b>hit</b>');
    expect(segs.map((s) => s.text).join('')).toBe('<script>x</script> hit');
    expect(segs.filter((s) => s.mark)).toHaveLength(1);
  });
  it('handles empty input', () => {
    expect(highlightSegments(null)).toEqual([]);
    expect(highlightSegments('')).toEqual([]);
  });
});

describe('hits', () => {
  const base = { id: 'i', title: 'T', project_slug: 'my-idea' };
  it('routes each kind', () => {
    expect(hitHref({ ...base, kind: 'project' })).toBe('/projects/my-idea');
    expect(hitHref({ ...base, kind: 'thread' })).toBe('/projects/my-idea/t/i');
    expect(hitHref({ ...base, kind: 'need' })).toContain('tab=needs');
    expect(hitHref({ ...base, project_slug: null, kind: 'person' }, 'ada')).toBe('/u/ada');
  });
  it('groups in a stable order and drops empty groups', () => {
    const mk = (kind: string) => ({ kind, id: kind, project_id: null, project_slug: null, title: kind, snippet: null, rank: 1, created_at: '' });
    const g = groupHits([mk('person'), mk('project'), mk('post')]);
    expect(g.map((x) => x.kind)).toEqual(['project', 'post', 'person']);
  });
});
