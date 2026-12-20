'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { HandHelping } from 'lucide-react';
import Modal from '@/components/build/modal';
import ActionButton from '@/components/build/action-button';
import { FormMessage, btnGhost, btnOutline, btnPrimary } from '@/components/build/ui';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Select, Textarea } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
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
        <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-marker/60 bg-marker-soft px-3 text-sm font-medium">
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
          <form action={action} className="grid gap-5">
            <input type="hidden" name="need_id" value={need.id} />
            <div className="grid gap-1.5 rounded-xl border border-dashed border-input bg-sunken p-4 text-sm">
              <p className="t-eyebrow">
                <span aria-hidden className="size-1.5 rounded-full bg-marker ring-1 ring-marker-foreground/20" />
                What you would do
              </p>
              <p className="font-display text-lg font-semibold leading-snug">{need.title}</p>
              {need.description && <p className="line-clamp-4 whitespace-pre-line text-ink-2">{need.description}</p>}
            </div>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">How long can you stay with it?</legend>
              <Segmented
                label="Time window"
                name="window"
                defaultValue="2w"
                className="w-full [&>label]:flex-1 [&>label]:justify-center"
                options={(Object.keys(WINDOWS) as WindowKey[]).map((k) => ({ value: k, label: WINDOWS[k].label }))}
              />
            </fieldset>

            <Field htmlFor={`hours-${need.id}`} label="Hours per week">
              <Select id={`hours-${need.id}`} name="hours" defaultValue={need.est_hours_week && HOURS_OPTIONS.includes(need.est_hours_week as 1) ? need.est_hours_week : 2}>
                {HOURS_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h} {h === 1 ? 'hour' : 'hours'}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              htmlFor={`note-${need.id}`}
              label="A note for the team (optional)"
              hint={<span className={`t-num ${note.length > NOTE_MAX - 20 ? 'text-warning' : ''}`}>{note.length} / {NOTE_MAX}</span>}
            >
              <Textarea
                id={`note-${need.id}`}
                name="note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What you bring, or one question"
              />
            </Field>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-input bg-card p-3 text-sm has-checked:border-primary/50 has-checked:bg-primary-soft/60">
              <Checkbox name="gentle" className="mt-0.5" />
              <span>
                <span className="block font-semibold">I am new here, go gentle</span>
                <span className="text-[0.8125rem] text-ink-2">The team will know to be patient and clear with you.</span>
              </span>
            </label>

            <FormMessage error={state.error} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Not now
              </button>
              <Button type="submit" loading={pending} leadingIcon={<HandHelping />}>
                {pending ? 'Sending…' : 'Send offer'}
              </Button>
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
