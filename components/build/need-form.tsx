'use client';

import { useActionState, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import Modal from '@/components/build/modal';
import { Field, FormMessage, btnGhost, btnOutline, btnPrimary, fieldCls } from '@/components/build/ui';
import { createNeed, updateNeed } from '@/lib/actions/needs';
import type { ActionState } from '@/lib/build/server-types';
import { DISCIPLINES } from '@/lib/disciplines';
import { NEED_SIZES, SIZE_META, needSize } from '@/lib/build/needs';
import type { NeedView, SkillOption, ThreadOption } from '@/lib/build/types';

const MAX_SKILLS = 8;

export default function NeedForm({
  projectId,
  skills,
  threads,
  need,
}: {
  projectId: string;
  skills: SkillOption[];
  threads: ThreadOption[];
  need?: NeedView;
}) {
  const editing = !!need;
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(editing ? updateNeed : createNeed, {});
  const [lens, setLens] = useState(need?.disciplineSlug ?? 'software');
  const [picked, setPicked] = useState<string[]>(need?.skills.map((s) => s.slug) ?? []);
  const [required, setRequired] = useState<string[]>(need?.skills.filter((s) => s.required).map((s) => s.slug) ?? []);
  const id = need?.id ?? 'new';

  const toggle = (slug: string) =>
    setPicked((p) => {
      if (p.includes(slug)) {
        setRequired((r) => r.filter((x) => x !== slug));
        return p.filter((x) => x !== slug);
      }
      return p.length >= MAX_SKILLS ? p : [...p, slug];
    });
  const toggleRequired = (slug: string) =>
    setRequired((r) => (r.includes(slug) ? r.filter((x) => x !== slug) : [...r, slug]));

  const visible = skills.filter((s) => s.disciplineSlug === lens || picked.includes(s.slug));
  const currentSize = need ? needSize(need) : 'M';

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={editing ? btnGhost : btnPrimary}>
        {editing ? <Pencil aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
        {editing ? 'Edit' : 'Add a need'}
        {editing && <span className="sr-only"> {need!.title}</span>}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit this need' : 'Ask for something specific'}
        description="Small, bounded asks get answered. Say what the person would do and roughly how long it takes."
      >
        {state.ok ? (
          <div className="space-y-4">
            <FormMessage message={state.message} />
            <button type="button" className={btnOutline} onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            {editing ? <input type="hidden" name="need_id" value={need!.id} /> : <input type="hidden" name="project_id" value={projectId} />}
            {picked.map((s) => (
              <input key={s} type="hidden" name="skills" value={s} />
            ))}
            {required.map((s) => (
              <input key={s} type="hidden" name="required_skills" value={s} />
            ))}

            <Field id={`t-${id}`} label="What do you need?">
              <input id={`t-${id}`} name="title" required minLength={3} maxLength={120} defaultValue={need?.title} placeholder="Review our draft privacy notice" className={fieldCls} />
            </Field>
            <Field id={`d-${id}`} label="What would they do?" hint="Context, links, and what done looks like.">
              <textarea id={`d-${id}`} name="description" rows={4} maxLength={4000} defaultValue={need?.description} className={fieldCls} />
            </Field>

            <Field id={`l-${id}`} label="Whose lens is this?" hint="Your lens is your professional angle.">
              <select id={`l-${id}`} name="discipline" value={lens} onChange={(e) => setLens(e.target.value)} className={fieldCls}>
                {DISCIPLINES.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.label}
                  </option>
                ))}
              </select>
            </Field>

            <fieldset>
              <legend className="text-sm font-medium">
                Skills wanted <span className="font-normal text-muted-foreground">({picked.length} of {MAX_SKILLS})</span>
              </legend>
              {visible.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">No listed skills for this lens. The lens alone is fine.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {visible.map((s) => {
                    const on = picked.includes(s.slug);
                    return (
                      <li key={s.slug}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(s.slug)}
                          className={`min-h-9 rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'border-primary bg-primary/10 font-medium text-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}
                        >
                          {s.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {picked.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {picked.map((slug) => {
                    const s = skills.find((x) => x.slug === slug);
                    return (
                      <li key={slug}>
                        <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs">
                          <input type="checkbox" checked={required.includes(slug)} onChange={() => toggleRequired(slug)} className="size-4 accent-[var(--primary)]" />
                          {s?.label ?? slug} is required
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </fieldset>

            <fieldset>
              <legend className="text-sm font-medium">How big is it?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {NEED_SIZES.map((s) => (
                  <label
                    key={s}
                    className="flex min-h-12 cursor-pointer flex-col justify-center rounded-lg border border-border px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
                  >
                    <input type="radio" name="size" value={s} defaultChecked={s === currentSize} className="sr-only" />
                    <span className="font-medium">{s}</span>
                    <span className="text-xs text-muted-foreground">{SIZE_META[s].estimate}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field id={`h-${id}`} label="Hours a week" hint="Optional">
                <input id={`h-${id}`} name="hours_week" type="number" min={1} max={80} inputMode="numeric" defaultValue={need?.est_hours_week ?? ''} className={fieldCls} />
              </Field>
              <Field id={`s-${id}`} label="Places">
                <input id={`s-${id}`} name="slots" type="number" min={1} max={20} inputMode="numeric" defaultValue={need?.slots ?? 1} className={fieldCls} />
              </Field>
              <Field id={`u-${id}`} label="Urgency">
                <select id={`u-${id}`} name="urgency" defaultValue={need?.urgency ?? 'normal'} className={fieldCls}>
                  <option value="low">Whenever</option>
                  <option value="normal">Normal</option>
                  <option value="high">Time-sensitive</option>
                </select>
              </Field>
            </div>

            {threads.length > 0 && (
              <Field id={`th-${id}`} label="Link a discussion" hint="Optional. Helps people see the context.">
                <select id={`th-${id}`} name="thread_id" defaultValue={need?.thread?.id ?? ''} className={fieldCls}>
                  <option value="">None</option>
                  {threads.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <FormMessage error={state.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" disabled={pending} className={btnPrimary}>
                {pending ? 'Saving…' : editing ? 'Save changes' : 'Add need'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
