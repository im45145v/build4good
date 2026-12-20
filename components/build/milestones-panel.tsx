'use client';

import { useActionState } from 'react';
import { CalendarDays, Check, CircleDot, Plus, Trash2, X } from 'lucide-react';
import { cn } from 'cn';
import { ProgressBar, Stat } from '@/components/ui/meter';
import ActionButton from '@/components/build/action-button';
import { Field, FormMessage, SectionTitle, btnGhost, btnPrimary, btnSm, fieldCls, detailsCls, summaryCls } from '@/components/build/ui';
import { createMilestone, deleteMilestone, setMilestoneStatus } from '@/lib/actions/build';
import type { ActionState } from '@/lib/build/server-types';
import { MAX_MILESTONES } from '@/lib/build/tasks';

export type MilestoneView = {
  id: string;
  title: string;
  description: string;
  due_on: string | null;
  status: 'planned' | 'in_progress' | 'done' | 'dropped';
  progress: number;
};

const STATUS_LABEL = { planned: 'Planned', in_progress: 'In progress', done: 'Done', dropped: 'Dropped' } as const;

function dueText(d: string | null) {
  if (!d) return null;
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export default function MilestonesPanel({
  projectId,
  milestones,
  overall,
  canEdit,
}: {
  projectId: string;
  milestones: MilestoneView[];
  overall: number;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createMilestone, {});
  const live = milestones.filter((m) => m.status !== 'dropped');
  return (
    <section aria-labelledby="ms-h" className="space-y-4">
      <SectionTitle count={live.length} hint="The plan, one step at a time.">
        <span id="ms-h">Milestones</span>
      </SectionTitle>
      {live.length > 0 && (
        <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-xs">
          <Stat label="Overall" value={<>{overall}<span className="text-lg text-ink-3">%</span></>} />
          <div className="grid flex-1 gap-1.5">
            <ProgressBar value={overall} label="Overall progress" tone={overall >= 100 ? 'success' : 'primary'} />
            <p className="t-caption t-num">
              {live.filter((m) => m.status === 'done').length} of {live.length} milestones done
            </p>
          </div>
        </div>
      )}
      {milestones.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input p-4 text-sm text-ink-2">
          No build plan yet. {canEdit ? 'Add the first milestone: one thing that would make this real.' : 'The team has not set milestones yet.'}
        </p>
      ) : (
        <ol className="relative grid gap-0">
          {milestones.map((m, i) => {
            const Icon = m.status === 'done' ? Check : m.status === 'dropped' ? X : m.status === 'in_progress' ? CircleDot : null;
            return (
              <li key={m.id} className={cn('relative grid grid-cols-[2rem_1fr] gap-x-3 pb-5 last:pb-0', m.status === 'dropped' && 'opacity-60')}>
                {i < milestones.length - 1 && <span aria-hidden className="absolute bottom-0 left-4 top-8 w-px -translate-x-1/2 border-l-2 border-dashed border-input" />}
                <span
                  aria-hidden
                  className={cn(
                    'z-10 flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold',
                    m.status === 'done' && 'border-success bg-success text-white dark:text-[oklch(0.2_0.03_150)]',
                    m.status === 'in_progress' && 'border-primary bg-primary-soft text-primary',
                    m.status === 'planned' && 'border-input bg-card text-ink-2',
                    m.status === 'dropped' && 'border-dashed border-input bg-sunken text-ink-3'
                  )}
                >
                  {Icon ? <Icon className="size-4" /> : <span className="t-num">{i + 1}</span>}
                </span>
                <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 shadow-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className={cn('t-h4', m.status === 'done' && 'line-through decoration-ink-3/60')}>{m.title}</h3>
                    <span className={cn('rounded-full border px-2 py-0.5 text-xs font-semibold', m.status === 'done' ? 'border-success/30 bg-success-soft text-success' : m.status === 'in_progress' ? 'border-primary/25 bg-primary-soft text-primary-soft-foreground' : 'border-border bg-sunken text-ink-2')}>
                      {STATUS_LABEL[m.status]}
                    </span>
                    {m.due_on && (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-2">
                        <CalendarDays aria-hidden className="size-3.5" />
                        {dueText(m.due_on)}
                      </span>
                    )}
                  </div>
                  {m.description && <p className="mt-1 whitespace-pre-line text-sm text-ink-2">{m.description}</p>}
                  <div className="mt-2.5 flex items-center gap-3">
                    <ProgressBar value={m.progress} label={`Progress on ${m.title}`} size="sm" tone={m.status === 'done' ? 'success' : 'primary'} />
                    <span className="t-num t-caption w-9 shrink-0 text-right">{m.progress}%</span>
                  </div>
                  {canEdit && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.status !== 'in_progress' && m.status !== 'dropped' && m.status !== 'done' && (
                        <ActionButton run={() => setMilestoneStatus(m.id, 'in_progress', projectId)} className={btnSm}>Start</ActionButton>
                      )}
                      {m.status !== 'done' && m.status !== 'dropped' && (
                        <ActionButton run={() => setMilestoneStatus(m.id, 'done', projectId)} className={btnSm}>Mark done</ActionButton>
                      )}
                      {(m.status === 'done' || m.status === 'dropped') && (
                        <ActionButton run={() => setMilestoneStatus(m.id, 'planned', projectId)} className={btnSm}>Reopen</ActionButton>
                      )}
                      {m.status !== 'dropped' && m.status !== 'done' && (
                        <ActionButton run={() => setMilestoneStatus(m.id, 'dropped', projectId)} confirm={`Drop "${m.title}"? It frees up a slot in the plan.`} className={btnGhost}>Drop</ActionButton>
                      )}
                      <ActionButton run={() => deleteMilestone(m.id, projectId)} confirm={`Delete "${m.title}"? Tasks stay, but lose this milestone.`} className={btnGhost} ariaLabel={`Delete milestone ${m.title}`}>
                        <Trash2 aria-hidden className="size-4" />
                      </ActionButton>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {canEdit &&
        (live.length >= MAX_MILESTONES ? (
          <p className="text-xs text-ink-2">
            The plan is full at {MAX_MILESTONES} milestones. Finish or drop one to add another.
          </p>
        ) : (
          <details className={detailsCls}>
            <summary className={summaryCls}>
              <Plus aria-hidden className="size-4" />
              Add a milestone
            </summary>
            <form action={action} className="mt-3 space-y-3">
              <input type="hidden" name="project_id" value={projectId} />
              <Field id="ms-title" label="Title">
                <input id="ms-title" name="title" required minLength={3} maxLength={140} placeholder="Working prototype with 3 real users" className={fieldCls} />
              </Field>
              <Field id="ms-desc" label="What does done look like?" hint="Optional.">
                <textarea id="ms-desc" name="description" rows={2} maxLength={2000} className={fieldCls} />
              </Field>
              <Field id="ms-due" label="Target date" hint="Optional.">
                <input id="ms-due" name="due_on" type="date" className={fieldCls} />
              </Field>
              <FormMessage error={state.error} message={state.message} />
              <button type="submit" disabled={pending} className={btnPrimary}>{pending ? 'Adding…' : 'Add milestone'}</button>
            </form>
          </details>
        ))}
    </section>
  );
}
