'use client';

import { useActionState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { Field, FormMessage, SectionTitle, btnGhost, btnOutline, btnPrimary, fieldCls } from '@/components/build/ui';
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
    <section aria-labelledby="ms-h" className="space-y-3">
      <SectionTitle count={live.length}>
        <span id="ms-h">Milestones</span>
      </SectionTitle>
      {live.length > 0 && (
        <div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Overall</span>
            <span>{overall}%</span>
          </div>
          <div role="progressbar" aria-label="Overall progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall} className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${overall}%` }} />
          </div>
        </div>
      )}
      {milestones.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No build plan yet. {canEdit ? 'Add the first milestone: one thing that would make this real.' : 'The team has not set milestones yet.'}
        </p>
      ) : (
        <ol className="space-y-2">
          {milestones.map((m) => (
            <li key={m.id} className={`rounded-xl border border-border/70 p-3 ${m.status === 'dropped' ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-sm font-medium ${m.status === 'done' ? 'line-through decoration-muted-foreground/50' : ''}`}>{m.title}</h3>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{STATUS_LABEL[m.status]}</span>
                {m.due_on && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarDays aria-hidden className="size-3.5" />
                    {dueText(m.due_on)}
                  </span>
                )}
              </div>
              {m.description && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{m.description}</p>}
              <div role="progressbar" aria-label={`Progress on ${m.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.progress} className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary/80" style={{ width: `${m.progress}%` }} />
              </div>
              {canEdit && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {m.status !== 'in_progress' && m.status !== 'dropped' && m.status !== 'done' && (
                    <ActionButton run={() => setMilestoneStatus(m.id, 'in_progress', projectId)} className={btnOutline}>Start</ActionButton>
                  )}
                  {m.status !== 'done' && m.status !== 'dropped' && (
                    <ActionButton run={() => setMilestoneStatus(m.id, 'done', projectId)} className={btnOutline}>Mark done</ActionButton>
                  )}
                  {(m.status === 'done' || m.status === 'dropped') && (
                    <ActionButton run={() => setMilestoneStatus(m.id, 'planned', projectId)} className={btnOutline}>Reopen</ActionButton>
                  )}
                  {m.status !== 'dropped' && m.status !== 'done' && (
                    <ActionButton run={() => setMilestoneStatus(m.id, 'dropped', projectId)} confirm={`Drop "${m.title}"? It frees up a slot in the plan.`} className={btnGhost}>Drop</ActionButton>
                  )}
                  <ActionButton run={() => deleteMilestone(m.id, projectId)} confirm={`Delete "${m.title}"? Tasks stay, but lose this milestone.`} className={btnGhost} ariaLabel={`Delete milestone ${m.title}`}>
                    <Trash2 aria-hidden className="size-4" />
                  </ActionButton>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {canEdit &&
        (live.length >= MAX_MILESTONES ? (
          <p className="text-xs text-muted-foreground">
            The plan is full at {MAX_MILESTONES} milestones. Finish or drop one to add another.
          </p>
        ) : (
          <details className="rounded-xl border border-border/70 p-4 text-sm">
            <summary className="flex min-h-10 cursor-pointer items-center gap-2 font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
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
