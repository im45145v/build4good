'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { HandHelping } from 'lucide-react';
import Modal from '@/components/build/modal';
import ActionButton from '@/components/build/action-button';
import { Field, FormMessage, btnGhost, btnOutline, btnPrimary, fieldCls } from '@/components/build/ui';
import { offerHelp, withdrawOffer, leaveTeam } from '@/lib/actions/needs';
import type { ActionState } from '@/lib/build/server-types';
import { HOURS_OPTIONS, NOTE_MAX, SIZE_META, WINDOWS, needSize, type WindowKey } from '@/lib/build/needs';
import type { NeedView } from '@/lib/build/types';

/**
 * "I can help" flow. Bottom sheet on mobile, dialog on desktop. Creates an
 * offer; the team accepts or declines. Also shows the viewer's own state
 * (offer sent / on the team) with a one-click release.
 */
export default function ClaimDialog({
  need,
  projectId,
  userId,
  isMember,
  loginHref,
}: {
  need: NeedView;
  projectId: string;
  userId: string | null;
  isMember: boolean;
  loginHref: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(offerHelp, {});
  const [note, setNote] = useState('');

  if (need.status !== 'open') return null;

  if (!userId) {
    return (
      <Link href={loginHref} className={btnPrimary}>
        <HandHelping aria-hidden className="size-4" />
        Sign in to help
      </Link>
    );
  }

  if (need.myOffer?.status === 'pending') {
    return (
      <>
        <span className="inline-flex min-h-10 items-center rounded-lg bg-muted px-3 text-sm sm:min-h-9">
          Offer sent. Waiting for the team.
        </span>
        <ActionButton run={() => withdrawOffer(need.myOffer!.id, projectId)} className={btnGhost}>
          Withdraw
        </ActionButton>
      </>
    );
  }

  if (isMember) return null;

  const size = needSize(need);
  const ok = state.ok === true;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPrimary}>
        <HandHelping aria-hidden className="size-4" />I can help
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Take this on?${size ? ` ${SIZE_META[size].estimate}.` : ''}`}
        description="The team will say yes or no. Nothing is committed until they do, and you can withdraw any time."
      >
        {ok ? (
          <div className="space-y-4">
            <FormMessage message={state.message} />
            <button type="button" className={btnOutline} onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="need_id" value={need.id} />
            <div className="rounded-lg bg-muted/60 p-3 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What you would do</p>
              <p className="mt-1 font-medium">{need.title}</p>
              {need.description && <p className="mt-1 line-clamp-4 whitespace-pre-line text-muted-foreground">{need.description}</p>}
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">How long can you stay with it?</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(WINDOWS) as WindowKey[]).map((k, i) => (
                  <label
                    key={k}
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
                  >
                    <input type="radio" name="window" value={k} defaultChecked={i === 1} className="accent-[var(--primary)]" />
                    {WINDOWS[k].label}
                  </label>
                ))}
              </div>
            </fieldset>

            <Field id={`hours-${need.id}`} label="Hours per week">
              <select id={`hours-${need.id}`} name="hours" defaultValue={need.est_hours_week && HOURS_OPTIONS.includes(need.est_hours_week as 1) ? need.est_hours_week : 2} className={fieldCls}>
                {HOURS_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h} {h === 1 ? 'hour' : 'hours'}
                  </option>
                ))}
              </select>
            </Field>

            <Field id={`note-${need.id}`} label="A note for the team (optional)" hint={`${note.length} / ${NOTE_MAX}`}>
              <textarea
                id={`note-${need.id}`}
                name="note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What you bring, or one question"
                className={fieldCls}
              />
            </Field>

            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" name="gentle" className="size-4 accent-[var(--primary)]" />
              I am new here, go gentle
            </label>

            <FormMessage error={state.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Not now
              </button>
              <button type="submit" disabled={pending} className={btnPrimary}>
                {pending ? 'Sending…' : 'Send offer'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

/** Shown on needs where the viewer's offer was accepted: calm one-click release. */
export function ReleaseButton({ projectId, userId }: { projectId: string; userId: string }) {
  return (
    <ActionButton
      run={() => leaveTeam(projectId, userId)}
      confirm="Step back from this idea? You can rejoin any time."
      className={btnGhost}
    >
      Release
    </ActionButton>
  );
}
