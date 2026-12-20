import { describe, expect, it } from 'vitest';
import {
  computeCoverage,
  lensNeedsDisclaimer,
  lensPrompt,
  lensStems,
  pickDefaultLens,
  postButtonLabel,
} from '@/lib/forum/lens';
import { extractMentions, splitMentions } from '@/lib/forum/mentions';
import {
  applyThreadFilters,
  cursorExpression,
  decodeCursor,
  encodeCursor,
  parseThreadFilters,
  sortColumn,
  threadListHref,
  type ThreadQueryBuilder,
} from '@/lib/forum/thread-query';
import { previewText, templateFor, THREAD_TEMPLATES, isAnswerable } from '@/lib/forum/templates';
import { friendlyError } from '@/lib/actions/errors';

describe('lens prompts', () => {
  it('returns the copy-doc prompt per lens and falls back to general', () => {
    expect(lensPrompt('legal')).toMatch(/smallest compliant version/);
    expect(lensPrompt('software')).toMatch(/simplest working version/);
    expect(lensPrompt('nonsense')).toBe('Share a thought or question.');
    expect(lensPrompt(null)).toBe('Share a thought or question.');
  });
  it('has three stems for every known lens', () => {
    for (const slug of ['legal', 'design', 'architecture', 'software', 'general', 'unknown']) {
      expect(lensStems(slug)).toHaveLength(3);
    }
  });
  it('flags professional lenses for the disclaimer', () => {
    expect(lensNeedsDisclaimer('legal')).toBe(true);
    expect(lensNeedsDisclaimer('health')).toBe(true);
    expect(lensNeedsDisclaimer('design')).toBe(false);
    expect(lensNeedsDisclaimer('general')).toBe(false);
  });
  it('labels the post button', () => {
    expect(postButtonLabel('legal')).toBe('Post as Legal lens');
    expect(postButtonLabel('general')).toBe('Post reply');
  });
  it('picks a valid default lens', () => {
    expect(pickDefaultLens('legal', ['legal', 'design'])).toBe('legal');
    expect(pickDefaultLens('zzz', ['legal'])).toBe('general');
    expect(pickDefaultLens(null, ['legal'])).toBe('general');
  });
});

describe('lens coverage', () => {
  it('counts lenses, ignores general/null, and lists priority gaps', () => {
    const c = computeCoverage(['software', 'software', 'design', null, undefined, 'general']);
    expect(c.present).toEqual([
      { slug: 'software', count: 2 },
      { slug: 'design', count: 1 },
    ]);
    expect(c.missing).toEqual(['legal', 'domain', 'architecture']);
  });
  it('never lists a present lens as missing', () => {
    expect(computeCoverage(['legal']).missing).not.toContain('legal');
  });
  it('handles empty input', () => {
    expect(computeCoverage([]).present).toEqual([]);
  });
});

describe('mentions', () => {
  it('extracts handles like the database trigger does', () => {
    expect(extractMentions('Hi @Meera-K and @dev_s, thanks')).toEqual(['meera-k', 'dev_s']);
  });
  it('ignores emails, paths, too-short handles and duplicates', () => {
    expect(extractMentions('mail me@example.com or /@foo/bar or @ab or @abc @ABC')).toEqual(['abc']);
  });
  it('caps at 10', () => {
    const body = Array.from({ length: 15 }, (_, i) => `@user${String(i).padStart(2, '0')}`).join(' ');
    expect(extractMentions(body)).toHaveLength(10);
  });
  it('splits text into text and mention parts', () => {
    expect(splitMentions('hello @sam, see this')).toEqual([
      { type: 'text', value: 'hello ' },
      { type: 'mention', handle: 'sam' },
      { type: 'text', value: ', see this' },
    ]);
    expect(splitMentions('no mentions')).toEqual([{ type: 'text', value: 'no mentions' }]);
  });
});

const UUID = '123e4567-e89b-12d3-a456-426614174000';

describe('thread filters and cursors', () => {
  const lenses = ['legal', 'design'];
  it('parses and sanitises search params', () => {
    const f = parseThreadFilters({ type: 'question', lens: 'legal', sort: 'new' }, lenses);
    expect(f).toMatchObject({ type: 'question', lens: 'legal', sort: 'new', cursor: null });
    const bad = parseThreadFilters({ type: 'evil', lens: 'x', sort: 'weird', cursor: 'zzz' }, lenses);
    expect(bad).toMatchObject({ type: null, lens: null, sort: 'active', cursor: null });
  });
  it('round-trips cursors and rejects tampering', () => {
    const c = { value: '2026-01-02T03:04:05.000Z', id: UUID };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor(Buffer.from('2026-01-02T03:04:05Z|not-a-uuid').toString('base64url'))).toBeNull();
    expect(decodeCursor(Buffer.from(`nope|${UUID}`).toString('base64url'))).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
  it('chooses the sort column and keyset expression', () => {
    expect(sortColumn('active')).toBe('last_post_at');
    expect(sortColumn('new')).toBe('created_at');
    expect(cursorExpression('active', null)).toBeNull();
    expect(cursorExpression('new', { value: '2026-01-02T00:00:00Z', id: UUID })).toBe(
      `created_at.lt."2026-01-02T00:00:00Z",and(created_at.eq."2026-01-02T00:00:00Z",id.lt.${UUID})`
    );
  });
  it('builds list links, dropping defaults', () => {
    const base = { type: null, lens: null, sort: 'active' as const };
    expect(threadListHref('food', base)).toBe('/projects/food');
    expect(threadListHref('food', { ...base, type: 'question' as const, lens: 'legal' }, { sort: 'new' })).toBe(
      '/projects/food?type=question&lens=legal&sort=new'
    );
    expect(threadListHref('food', { ...base, type: 'question' as const }, { type: null })).toBe('/projects/food');
  });
});

class Recorder implements ThreadQueryBuilder {
  calls: [string, ...unknown[]][] = [];
  eq(c: string, v: unknown) { this.calls.push(['eq', c, v]); return this; }
  is(c: string, v: null) { this.calls.push(['is', c, v]); return this; }
  or(e: string) { this.calls.push(['or', e]); return this; }
  order(c: string, o: { ascending: boolean }) { this.calls.push(['order', c, o.ascending]); return this; }
  limit(n: number) { this.calls.push(['limit', n]); return this; }
}

describe('applyThreadFilters', () => {
  const filters = (over = {}) => ({ type: null, lens: null, sort: 'active' as const, cursor: null, ...over });

  it('scopes to the project, hides moderated threads and orders by activity', () => {
    const q = applyThreadFilters(new Recorder(), filters(), { projectId: 'p1', pinned: false, lensId: null });
    expect(q.calls).toEqual([
      ['eq', 'project_id', 'p1'],
      ['is', 'hidden_at', null],
      ['is', 'deleted_at', null],
      ['eq', 'pinned', false],
      ['order', 'last_post_at', false],
      ['order', 'id', false],
      ['limit', 21],
    ]);
  });
  it('adds type, lens and unanswered filters', () => {
    const q = applyThreadFilters(
      new Recorder(),
      filters({ type: 'question', sort: 'unanswered' }),
      { projectId: 'p1', pinned: false, lensId: 4 }
    );
    expect(q.calls).toContainEqual(['eq', 'type', 'question']);
    expect(q.calls).toContainEqual(['eq', 'posts.lens_discipline_id', 4]);
    expect(q.calls).toContainEqual(['eq', 'reply_count', 0]);
    expect(q.calls).toContainEqual(['is', 'resolved_at', null]);
    expect(q.calls).toContainEqual(['order', 'created_at', false]);
  });
  it('applies the cursor to the unpinned list only', () => {
    const cursor = { value: '2026-01-02T00:00:00Z', id: UUID };
    const main = applyThreadFilters(new Recorder(), filters({ cursor }), { projectId: 'p', pinned: false, lensId: null });
    expect(main.calls.some((c) => c[0] === 'or')).toBe(true);
    const pinned = applyThreadFilters(new Recorder(), filters({ cursor }), { projectId: 'p', pinned: true, lensId: null, limit: 3 });
    expect(pinned.calls.some((c) => c[0] === 'or')).toBe(false);
    expect(pinned.calls).toContainEqual(['limit', 3]);
  });
});

describe('templates and previews', () => {
  it('offers every thread type except update', () => {
    const kinds = THREAD_TEMPLATES.map((t) => t.kind);
    expect(kinds).toEqual(['question', 'critique_request', 'expert_wanted', 'resource', 'discussion', 'retro']);
    expect(kinds).not.toContain('update');
    expect(templateFor('expert_wanted').needsWanted).toBe(true);
    expect(templateFor('bogus').kind).toBe('discussion');
  });
  it('knows which types take accepted answers', () => {
    expect(isAnswerable('question')).toBe(true);
    expect(isAnswerable('discussion')).toBe(false);
  });
  it('flattens markdown into a short preview', () => {
    expect(previewText('**Bold** and `code`\n\n- item one\n- item two')).toBe('Bold and code item one item two');
    const long = previewText('word '.repeat(100), 50);
    expect(long.length).toBeLessThanOrEqual(50);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('friendlyError for forum SQLSTATEs', () => {
  it.each([
    ['RL001', /posting fast/],
    ['SP001', /too many links/],
    ['SP002', /already posted/],
    ['TL001', /locked/],
    ['NF001', /no longer exists/],
    ['ST001', /status change/],
    ['CP001', /cannot be continued/],
    ['CP002', /archived/],
    ['42501', /permission/],
  ])('maps %s to a kind message', (code, pattern) => {
    expect(friendlyError({ code })).toMatch(pattern);
  });
  it('never leaks raw database text', () => {
    expect(friendlyError({ code: 'XX000', message: 'relation "secret" does not exist' })).toBe(
      'Something went wrong. Please try again.'
    );
  });
});
