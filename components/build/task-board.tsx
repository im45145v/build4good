'use client';

import { useActionState, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { ArrowRight, CalendarDays, MoreHorizontal, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { cn } from 'cn';
import { Avatar } from '@/components/brand/avatar';
import { EmptyBlock, Field, FormMessage, SectionTitle, btnPrimary, fieldCls, detailsCls, summaryCls } from '@/components/build/ui';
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


const COL_DOT: Record<string, string> = { todo: 'bg-ink-3', in_progress: 'bg-primary', review: 'bg-marker', done: 'bg-success' };
const menuItemCls = 'flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/45';

/** Accessible move menu: a native disclosure with a labelled trigger; closes after an action. */
function TaskMenu({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={ref}
      className="relative ml-auto"
      onKeyDown={(e) => {
        if (e.key === 'Escape') ref.current?.removeAttribute('open');
      }}
      onClick={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest('[role=menuitem]')) ref.current?.removeAttribute('open');
      }}
    >
      <summary
        aria-label={`Actions for ${title}`}
        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-ink-2 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45 [&::-webkit-details-marker]:hidden"
      >
        <MoreHorizontal aria-hidden className="size-4" />
      </summary>
      <div role="menu" aria-label={`Actions for ${title}`} className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-border bg-popover p-1 shadow-lg">
        {children}
      </div>
    </details>
  );
}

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
    <section aria-labelledby="tasks-h" className="space-y-4">
      <SectionTitle count={tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length} hint="Small steps, a few days each.">
        <span id="tasks-h">Tasks</span>
      </SectionTitle>

      <p role="alert" aria-live="polite" className={error ? 'text-sm text-destructive' : 'sr-only'}>
        {error}
      </p>

      {!hasAny ? (
        <EmptyBlock art="threads" title="No tasks yet.">
          {isMember ? 'Add the first small step. Keep each one under a few days.' : 'Team members can add tasks here.'}
        </EmptyBlock>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {TASK_COLUMNS.map((col) => (
            <div key={col.status} className="rounded-xl border border-border bg-sunken/70 p-2.5" role="group" aria-labelledby={`col-${col.status}`}>
              <h3 id={`col-${col.status}`} className="mb-2.5 flex items-center gap-2 px-1 text-sm font-semibold">
                <span aria-hidden className={cn('size-2.5 rounded-full', COL_DOT[col.status])} />
                {col.label}
                <span className="t-num ml-auto rounded-full bg-card px-2 text-xs font-medium text-ink-2 ring-1 ring-border">{grouped[col.status].length}</span>
              </h3>
              <ul className="grid gap-2">
                {grouped[col.status].map((t) => {
                  const mine = t.assignee_id === userId;
                  const canAct = isMember && (canManage || mine || t.created_by === userId || t.assignee_id === null);
                  const overdue = isOverdue(t.due_on, t.status);
                  const assignee = members.find((m) => m.id === t.assignee_id);
                  const ms = milestoneOf(t.milestone_id);
                  return (
                    <li key={t.id} className={cn('rounded-lg border border-border bg-card p-3 text-sm shadow-xs', t.status === 'done' && 'bg-card/70')}>
                      <p className={cn('break-words font-semibold leading-snug', t.status === 'done' && 'text-ink-2 line-through decoration-ink-3/50')}>{t.title}</p>
                      {ms && <p className="mt-1 truncate text-xs text-ink-3">{ms}</p>}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-ink-2">
                        {assignee ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Avatar seed={assignee.id} name={assignee.name} size={20} />
                            <span className="max-w-[7rem] truncate">{assignee.name}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-ink-3">
                            <span aria-hidden className="size-5 rounded-full border border-dashed border-ink-3" />
                            Unassigned
                          </span>
                        )}
                        {t.due_on && (
                          <span className={cn('inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium', overdue ? 'bg-danger-soft text-destructive' : 'bg-sunken')}>
                            <CalendarDays aria-hidden className="size-3" />
                            {overdue ? 'Overdue ' : 'Due '}
                            {new Date(`${t.due_on}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                          </span>
                        )}
                        {canAct && (
                          <TaskMenu title={t.title}>
                            {nextStatuses(t.status).map((s) => (
                              <button
                                key={s}
                                type="button"
                                role="menuitem"
                                className={menuItemCls}
                                onClick={() => optimistic(t.id, { status: s }, () => moveTask(t.id, s, projectId))}
                              >
                                <ArrowRight aria-hidden className="size-4 text-ink-3" />
                                {MOVE_LABEL[s]}
                              </button>
                            ))}
                            {userId && t.assignee_id === null && (
                              <button type="button" role="menuitem" className={menuItemCls} onClick={() => optimistic(t.id, { assignee_id: userId }, () => assignTask(t.id, userId, projectId))}>
                                <UserPlus aria-hidden className="size-4 text-ink-3" />
                                Take it
                              </button>
                            )}
                            {mine && (
                              <button type="button" role="menuitem" className={menuItemCls} onClick={() => optimistic(t.id, { assignee_id: null }, () => assignTask(t.id, null, projectId))}>
                                <UserMinus aria-hidden className="size-4 text-ink-3" />
                                Release
                              </button>
                            )}
                            {canManage && members.length > 0 && (
                              <div className="border-t border-dashed border-input px-2 pb-1 pt-2" data-keep-open>
                                <label className="mb-1 block text-xs font-semibold" htmlFor={`as-${t.id}`}>Assign {t.title}</label>
                                <select
                                  id={`as-${t.id}`}
                                  value={t.assignee_id ?? ''}
                                  onChange={(e) => {
                                    const v = e.target.value || null;
                                    optimistic(t.id, { assignee_id: v }, () => assignTask(t.id, v, projectId));
                                  }}
                                  className={fieldCls + ' !min-h-9 !py-1 text-xs'}
                                >
                                  <option value="">Unassigned</option>
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>{m.name}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                role="menuitem"
                                className={menuItemCls + ' text-destructive'}
                                onClick={() => {
                                  if (window.confirm(`Delete "${t.title}"?`)) remove(t.id);
                                }}
                              >
                                <Trash2 aria-hidden className="size-4" />
                                Delete task
                              </button>
                            )}
                          </TaskMenu>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {grouped[col.status].length === 0 && <p className="px-2 py-3 text-center text-xs text-ink-3">Nothing here.</p>}
            </div>
          ))}
        </div>
      )}

      {isMember && (
        <details className={detailsCls}>
          <summary className={summaryCls}>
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
