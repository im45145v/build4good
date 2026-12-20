// Pure helpers for the lightweight task board and milestones.

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'cancelled';

export const TASK_COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'Doing' },
  { status: 'review', label: 'In review' },
  { status: 'done', label: 'Done' },
];

export function isTaskStatus(v: string | null | undefined): v is TaskStatus {
  return (
    v === 'todo' || v === 'in_progress' || v === 'review' || v === 'done' || v === 'cancelled'
  );
}

export type TaskLike = {
  id: string;
  status: string;
  position: number;
  due_on: string | null;
  created_at: string;
  milestone_id?: string | null;
};

/** Within a column: manual position, then soonest due date (undated last), then oldest. */
export function compareTasks(a: TaskLike, b: TaskLike): number {
  if (a.position !== b.position) return a.position - b.position;
  if (a.due_on !== b.due_on) {
    if (!a.due_on) return 1;
    if (!b.due_on) return -1;
    return a.due_on < b.due_on ? -1 : 1;
  }
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

export function sortTasks<T extends TaskLike>(tasks: T[]): T[] {
  return [...tasks].sort(compareTasks);
}

export function groupTasks<T extends TaskLike>(tasks: T[]): Record<TaskStatus, T[]> {
  const out: Record<TaskStatus, T[]> = { todo: [], in_progress: [], review: [], done: [], cancelled: [] };
  for (const t of sortTasks(tasks)) {
    if (isTaskStatus(t.status)) out[t.status].push(t);
  }
  return out;
}

/** Moves offered for a task, as plain buttons (no drag and drop). */
export function nextStatuses(status: string): TaskStatus[] {
  switch (status) {
    case 'todo':
      return ['in_progress', 'done'];
    case 'in_progress':
      return ['review', 'done', 'todo'];
    case 'review':
      return ['done', 'in_progress'];
    case 'done':
      return ['in_progress'];
    default:
      return ['todo'];
  }
}

export function isOverdue(due: string | null, status: string, now: number = Date.now()): boolean {
  if (!due || status === 'done' || status === 'cancelled') return false;
  // due_on is a calendar date; overdue after the end of that day (UTC)
  return new Date(`${due}T23:59:59Z`).getTime() < now;
}

// ---- milestones --------------------------------------------------------------

export type MilestoneStatus = 'planned' | 'in_progress' | 'done' | 'dropped';
export const MAX_MILESTONES = 5;

export type MilestoneLike = { id: string; status: string };

/** 0..100. Uses linked tasks when there are any, otherwise the milestone's own status. */
export function milestoneProgress(
  m: MilestoneLike,
  tasks: { milestone_id?: string | null; status: string }[]
): number {
  const linked = tasks.filter((t) => t.milestone_id === m.id && t.status !== 'cancelled');
  if (linked.length > 0) {
    const done = linked.filter((t) => t.status === 'done').length;
    return Math.round((done / linked.length) * 100);
  }
  if (m.status === 'done') return 100;
  if (m.status === 'in_progress') return 50;
  return 0;
}

export function overallProgress(
  milestones: MilestoneLike[],
  tasks: { milestone_id?: string | null; status: string }[]
): number {
  const live = milestones.filter((m) => m.status !== 'dropped');
  if (live.length === 0) return 0;
  const sum = live.reduce((acc, m) => acc + milestoneProgress(m, tasks), 0);
  return Math.round(sum / live.length);
}
