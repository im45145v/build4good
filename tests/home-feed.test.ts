import { describe, expect, it } from 'vitest';
import { describeFeedEvent, pickFirstTenMinutes, rankIdeas, type IdeaCandidate, type NeedMatch } from '@/lib/home/feed';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const idea = (o: Partial<IdeaCandidate> & { id: string }): IdeaCandidate => ({
  slug: o.id, title: o.id, summary: '', status: 'active', upvote_count: 0, featured: false,
  open_needs_count: 0, thread_count: 0, updated_at: new Date(NOW - 86_400_000).toISOString(),
  created_at: new Date(NOW - 86_400_000 * 5).toISOString(), ...o,
});
const need = (o: Partial<NeedMatch> & { need_id: string; project_id: string }): NeedMatch => ({
  project_slug: o.project_id, title: 'N', discipline_id: 3, score: 60, matched_skills: ['UX design'],
  urgency: 'normal', est_hours_week: null, ...o,
});

describe('rankIdeas', () => {
  it('drops archived and paused ideas', () => {
    const r = rankIdeas([idea({ id: 'a', status: 'archived' }), idea({ id: 'b', status: 'paused' }), idea({ id: 'c' })], { now: NOW });
    expect(r.map((i) => i.id)).toEqual(['c']);
  });
  it('ranks a strong need match above a merely popular idea', () => {
    const r = rankIdeas([idea({ id: 'pop', upvote_count: 6 }), idea({ id: 'fit' })], {
      now: NOW, matches: [need({ need_id: 'n', project_id: 'fit', score: 90 })],
    });
    expect(r[0].id).toBe('fit');
    expect(r[0].reason).toMatch(/UX design/);
  });
  it('is deterministic on ties and marks followed ideas', () => {
    const r = rankIdeas([idea({ id: 'b' }), idea({ id: 'a' })], { now: NOW, followedIds: new Set(['a']) });
    expect(r.find((i) => i.id === 'a')?.following).toBe(true);
    const r2 = rankIdeas([idea({ id: 'b' }), idea({ id: 'a' })], { now: NOW });
    expect(r2.map((i) => i.id)).toEqual(['a', 'b']);
  });
  it('decays stale ideas', () => {
    const old = idea({ id: 'old', updated_at: new Date(NOW - 90 * 86_400_000).toISOString() });
    const fresh = idea({ id: 'fresh' });
    expect(rankIdeas([old, fresh], { now: NOW })[0].id).toBe('fresh');
  });
});

describe('pickFirstTenMinutes', () => {
  const ideas = rankIdeas([idea({ id: 'x' }), idea({ id: 'y' })], { now: NOW });
  it('always returns exactly three items', () => {
    const empty = pickFirstTenMinutes({ hasProfile: false, disciplineSlugs: [], needs: [], questions: [], ideas: [] });
    expect(empty).toHaveLength(3);
    expect(empty[0].kind).toBe('profile');
    const full = pickFirstTenMinutes({
      hasProfile: true, disciplineSlugs: ['legal'], hoursPerWeek: 3,
      needs: [need({ need_id: '1', project_id: 'p', score: 80 }), need({ need_id: '2', project_id: 'q', score: 40 })],
      questions: [{ id: 't', title: 'Q', project_slug: 'p', type: 'expert_wanted', wanted_discipline_slugs: ['legal'] }],
      ideas,
    });
    expect(full).toHaveLength(3);
    expect(full.map((f) => f.kind)).toEqual(['need', 'thread', 'idea']);
    expect(full[1].detail).toMatch(/Legal/);
  });
  it('has no duplicate links and falls back when pieces are missing', () => {
    const r = pickFirstTenMinutes({ hasProfile: true, disciplineSlugs: ['design'], needs: [], questions: [], ideas: [] });
    expect(r).toHaveLength(3);
    expect(new Set(r.map((x) => x.href)).size).toBe(3);
  });
  it('prefers a question that asks for the member lens', () => {
    const r = pickFirstTenMinutes({
      hasProfile: true, disciplineSlugs: ['health'], needs: [], ideas,
      questions: [
        { id: 'a', title: 'A', project_slug: 'p', type: 'question', wanted_discipline_slugs: [] },
        { id: 'b', title: 'B', project_slug: 'p', type: 'expert_wanted', wanted_discipline_slugs: ['health'] },
      ],
    });
    expect(r.find((x) => x.kind === 'thread')?.href).toContain('/t/b');
  });
});

describe('describeFeedEvent', () => {
  const e = { id: '1', created_at: '', action: 'thread_created', project_slug: 's', project_title: 'S', thread_id: 't', thread_title: 'Hi',
    need_id: null, need_title: null, need_discipline_id: null, update_title: null, meta: null };
  it('links threads to their page', () => {
    expect(describeFeedEvent(e).href).toBe('/projects/s/t/t');
  });
  it('describes status changes', () => {
    expect(describeFeedEvent({ ...e, action: 'status_changed', meta: { new_status: 'needs-repo' } }).text).toContain('needs repo');
  });
});
