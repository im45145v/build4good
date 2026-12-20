import { describe, expect, it } from 'vitest';
import {
  groupTasks,
  isOverdue,
  milestoneProgress,
  nextStatuses,
  overallProgress,
  sortTasks,
} from '@/lib/build/tasks';
import { daysSince, updateNudge } from '@/lib/build/updates';
import { groupByLens, splitCore } from '@/lib/build/team';

const t = (id: string, over: Partial<Parameters<typeof sortTasks>[0][number]> = {}) => ({
  id,
  status: 'todo',
  position: 0,
  due_on: null as string | null,
  created_at: '2026-01-01T00:00:00Z',
  milestone_id: null as string | null,
  ...over,
});

describe('task ordering', () => {
  it('orders by position, then due date (undated last), then age', () => {
    const sorted = sortTasks([
      t('c', { position: 1 }),
      t('undated', { position: 0 }),
      t('soon', { position: 0, due_on: '2026-02-01' }),
      t('later', { position: 0, due_on: '2026-03-01' }),
      t('old', { position: 0, created_at: '2025-01-01T00:00:00Z' }),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(['soon', 'later', 'old', 'undated', 'c']);
  });
  it('does not mutate the input', () => {
    const input = [t('b', { position: 2 }), t('a', { position: 1 })];
    sortTasks(input);
    expect(input[0].id).toBe('b');
  });
  it('groups into columns and drops unknown statuses', () => {
    const g = groupTasks([t('1'), t('2', { status: 'done' }), t('3', { status: 'in_progress' }), t('4', { status: 'weird' })]);
    expect(g.todo).toHaveLength(1);
    expect(g.done).toHaveLength(1);
    expect(g.in_progress).toHaveLength(1);
  });
  it('offers sensible next moves', () => {
    expect(nextStatuses('todo')).toContain('in_progress');
    expect(nextStatuses('done')).toEqual(['in_progress']);
  });
  it('flags overdue only for unfinished dated tasks', () => {
    const now = Date.parse('2026-06-10T12:00:00Z');
    expect(isOverdue('2026-06-09', 'todo', now)).toBe(true);
    expect(isOverdue('2026-06-10', 'todo', now)).toBe(false);
    expect(isOverdue('2026-06-01', 'done', now)).toBe(false);
    expect(isOverdue(null, 'todo', now)).toBe(false);
  });
});

describe('milestone progress', () => {
  const m = { id: 'm1', status: 'planned' };
  it('uses linked tasks when present, ignoring cancelled', () => {
    const tasks = [
      { milestone_id: 'm1', status: 'done' },
      { milestone_id: 'm1', status: 'todo' },
      { milestone_id: 'm1', status: 'cancelled' },
      { milestone_id: 'other', status: 'done' },
    ];
    expect(milestoneProgress(m, tasks)).toBe(50);
  });
  it('falls back to milestone status without tasks', () => {
    expect(milestoneProgress({ id: 'x', status: 'done' }, [])).toBe(100);
    expect(milestoneProgress({ id: 'x', status: 'in_progress' }, [])).toBe(50);
    expect(milestoneProgress({ id: 'x', status: 'planned' }, [])).toBe(0);
  });
  it('averages live milestones and ignores dropped ones', () => {
    const ms = [
      { id: 'a', status: 'done' },
      { id: 'b', status: 'planned' },
      { id: 'c', status: 'dropped' },
    ];
    expect(overallProgress(ms, [])).toBe(50);
    expect(overallProgress([], [])).toBe(0);
  });
});

describe('update cadence', () => {
  const now = Date.parse('2026-06-10T00:00:00Z');
  it('counts whole days', () => {
    expect(daysSince('2026-06-03T00:00:00Z', now)).toBe(7);
    expect(daysSince(null, now)).toBeNull();
  });
  it('nudges live projects after a week, not ideas or archived', () => {
    expect(updateNudge('active', '2026-06-01T00:00:00Z', now).stale).toBe(true);
    expect(updateNudge('active', '2026-06-08T00:00:00Z', now).stale).toBe(false);
    expect(updateNudge('active', null, now).stale).toBe(true);
    expect(updateNudge('idea', null, now).stale).toBe(false);
    expect(updateNudge('archived', null, now).stale).toBe(false);
  });
});

describe('team helpers', () => {
  const mk = (id: string, joinedAt: string, extra = {}) => ({
    userId: id, roleLabel: 'Contributor', disciplineSlug: null as string | null, joinedAt, ...extra,
  });
  it('puts the proposer first and caps the core team', () => {
    const members = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => mk(id, `2026-01-0${i + 1}T00:00:00Z`, id === 'g' ? { isProposer: true } : {}));
    const { core, contributors } = splitCore(members);
    expect(core).toHaveLength(6);
    expect(core[0].userId).toBe('g');
    expect(contributors.map((m) => m.userId)).toEqual(['f']);
  });
  it('groups by lens with general last', () => {
    const g = groupByLens([mk('1', 'x'), mk('2', 'x', { disciplineSlug: 'legal' }), mk('3', 'x', { disciplineSlug: 'design' })]);
    expect(g.map((x) => x.slug)).toEqual(['design', 'legal', 'general']);
  });
});
