'use client';

import { useActionState, useMemo, useState, useTransition } from 'react';
import { CalendarDays, ListChecks, Plus, Trash2 } from 'lucide-react';
import { EmptyBlock, Field, FormMessage, SectionTitle, btnGhost, btnOutline, btnPrimary, fieldCls } from '@/components/build/ui';
import { assignTask, createTask, deleteTask, moveTask } from '@/lib/actions/build';
import type { ActionState } from '@/lib/build/server-types';
import { TASK_COLUMNS, groupTasks, isOverdue, nextStatuses, type TaskStatus } from '@/lib/build/tasks';

export type TaskView = {
  id: string;
  title: string;
  status: string;
  position: number;
  due_on: string | null;
  created_at: string;
  milestone_id: string | null;
  assignee_id: string | null;
  created_by: string | null;
};

const MOVE_LABEL: Record<TaskStatus, string> = {
  todo: 'Back to to do',
  in_progress: 'Start',
  review: 'Ask for review',
  done: 'Mark done',
  cancelled: 'Cancel',
};

/** Drag-free task board. Moves are buttons; updates are optimistic with rollback on error. */
export default function TaskBoard({
  projectId,
  tasks: initial,
  milestones,
  members,
  userId,
  isMember,
  canManage,
}: {
  projectId: string;
  tasks: TaskView[];
  milestones: { id: string; title: string }[];
  members: { id: string; name: string }[];
  userId: string | null;
  isMember: boolean;
  canManage: boolean;
}) {
  const [tasks, setTasks] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [, start] = useTransition();
  const [state, action, pending] = useActionState<ActionState, FormData>(createTask, {});
  const [synced, setSynced] = useState(initial);
  if (synced !== initial) {
    // server re-render delivered fresh data
    setSynced(initial);
    setTasks(initial);
  }

  const grouped = useMemo(() => groupTasks(tasks), [tasks]);
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.name ?? null;
  const milestoneOf = (id: string | null) => milestones.find((m) => m.id === id)?.title ?? null;

  function optimistic(id: string, patch: Partial<TaskView>, run: () => Promise<ActionState>) {
    const before = tasks;
    setError(undefined);
    setTasks((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    start(async () => {
      const r = await run();
      if (r.error) {
        setTasks(before);
        setError(r.error);
      }
    });
  }

  function remove(id: string) {
    const before = tasks;
    setTasks((t) => t.filter((x) => x.id !== id));
    start(async () => {
      const r = await deleteTask(id, projectId);
      if (r.error) {
        setTasks(before);
        setError(r.error);
      }
    });
  }

  const hasAny = tasks.length > 0;

  return (
    <section aria-labelledby="tasks-h" className="space-y-3">
      <SectionTitle count={tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length}>
        <span id="tasks-h">Tasks</span>
      </SectionTitle>

      <p role="alert" aria-live="polite" className={error ? 'text-sm text-destructive' : 'sr-only'}>
        {error}
      </p>

      {!hasAny ? (
        <EmptyBlock icon={<ListChecks className="size-5" />} title="No tasks yet.">
          {isMember ? 'Add the first small step. Keep each one under a few days.' : 'Team members can add tasks here.'}
        </EmptyBlock>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TASK_COLUMNS.map((col) => (
            <div key={col.status} className="rounded-2xl bg-muted/40 p-3" role="group" aria-labelledby={`col-${col.status}`}>
              <h3 id={`col-${col.status}`} className="mb-2 flex items-center justify-between text-sm font-medium">
                {col.label}
                <span className="text-xs font-normal text-muted-foreground">{grouped[col.status].length}</span>
              </h3>
              <ul className="space-y-2">
                {grouped[col.status].map((t) => {
                  const mine = t.assignee_id === userId;
                  const canAct = isMember && (canManage || mine || t.created_by === userId || t.assignee_id === null);
                  const overdue = isOverdue(t.due_on, t.status);
                  return (
                    <li key={t.id} className="rounded-xl border border-border/70 bg-card p-3 text-sm shadow-xs">
                      <p className="break-words font-medium">{t.title}</p>
                      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span>{nameOf(t.assignee_id) ?? 'Unassigned'}</span>
                        {t.due_on && (
                          <span className={`inline-flex items-center gap-1 ${overdue ? 'font-medium text-destructive' : ''}`}>
                            <CalendarDays aria-hidden className="size-3" />
                            {overdue ? 'Overdue ' : 'Due '}
                            {new Date(`${t.due_on}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                          </span>
                        )}
                        {milestoneOf(t.milestone_id) && <span>{milestoneOf(t.milestone_id)}</span>}
                      </p>
                      {canAct && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {nextStatuses(t.status).map((s) => (
                            <button
                              key={s}
                              type="button"
                              className={btnOutline + ' !min-h-9 !px-2.5 text-xs'}
                              onClick={() =>
                                optimistic(t.id, { status: s }, () => moveTask(t.id, s, projectId))
                              }
                            >
                              {MOVE_LABEL[s]}
                              <span className="sr-only">: {t.title}</span>
                            </button>
                          ))}
                          {userId && t.assignee_id === null && (
                            <button type="button" className={btnGhost + ' !min-h-9 text-xs'} onClick={() => optimistic(t.id, { assignee_id: userId }, () => assignTask(t.id, userId, projectId))}>
                              Take it<span className="sr-only">: {t.title}</span>
                            </button>
                          )}
                          {mine && (
                            <button type="button" className={btnGhost + ' !min-h-9 text-xs'} onClick={() => optimistic(t.id, { assignee_id: null }, () => assignTask(t.id, null, projectId))}>
                              Release<span className="sr-only">: {t.title}</span>
                            </button>
                          )}
                          {canManage && members.length > 0 && (
                            <>
                              <label className="sr-only" htmlFor={`as-${t.id}`}>Assign {t.title}</label>
                              <select
                                id={`as-${t.id}`}
                                value={t.assignee_id ?? ''}
                                onChange={(e) => {
                                  const v = e.target.value || null;
                                  optimistic(t.id, { assignee_id: v }, () => assignTask(t.id, v, projectId));
                                }}
                                className={fieldCls + ' !min-h-9 !w-auto !py-1 text-xs'}
                              >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.id} value={m.id}>{m.name}</option>
                                ))}
                              </select>
                            </>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              className={btnGhost + ' !min-h-9 text-xs'}
                              aria-label={`Delete task ${t.title}`}
                              onClick={() => {
                                if (window.confirm(`Delete "${t.title}"?`)) remove(t.id);
                              }}
                            >
                              <Trash2 aria-hidden className="size-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {grouped[col.status].length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Nothing here.</p>}
            </div>
          ))}
        </div>
      )}

      {isMember && (
        <details className="rounded-xl border border-border/70 p-4 text-sm">
          <summary className="flex min-h-10 cursor-pointer items-center gap-2 font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <Plus aria-hidden className="size-4" />
            Add a task
          </summary>
          <form action={action} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="project_id" value={projectId} />
            <div className="sm:col-span-2">
              <Field id="task-title" label="Task">
                <input id="task-title" name="title" required minLength={3} maxLength={140} placeholder="Sketch the SMS fallback flow" className={fieldCls} />
              </Field>
            </div>
            <Field id="task-ms" label="Milestone" hint="Optional.">
              <select id="task-ms" name="milestone_id" defaultValue="" className={fieldCls}>
                <option value="">None</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
            </Field>
            <Field id="task-due" label="Due" hint="Optional.">
              <input id="task-due" name="due_on" type="date" className={fieldCls} />
            </Field>
            <Field id="task-assignee" label="Assign to" hint={canManage ? undefined : 'You can assign yourself.'}>
              <select id="task-assignee" name="assignee_id" defaultValue="" className={fieldCls}>
                <option value="">Unassigned</option>
                {(canManage ? members : members.filter((m) => m.id === userId)).map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
            <div className="space-y-2 sm:col-span-2">
              <FormMessage error={state.error} message={state.message} />
              <button type="submit" disabled={pending} className={btnPrimary}>{pending ? 'Adding…' : 'Add task'}</button>
            </div>
          </form>
        </details>
      )}
    </section>
  );
}
