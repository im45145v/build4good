'use client';

import Link from 'next/link';
import { useActionState, useId, useState } from 'react';
import { CircleHelp, MessagesSquare, PenLine, Send, UserSearch, BookMarked, Megaphone, Repeat2, type LucideIcon } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from 'cn';
import { createThread, type ForumState } from '@/lib/actions/forum';
import { RESTRICTION_BODY, restrictionTitle, type Restriction } from '@/lib/forum/standing';
import { THREAD_TEMPLATES, templateFor } from '@/lib/forum/templates';
import { postButtonLabel } from '@/lib/forum/lens';
import { DISCIPLINES, getDiscipline } from '@/lib/disciplines';
import { FORUM_LIMITS } from '@/lib/forum/types';
import { BodyEditor, DisclaimerAck, LensPrompt, LensSelect } from '@/components/forum/editor-parts';
import LensBadge from '@/components/forum/lens-badge';

const TYPE_ART: Record<string, { Icon: LucideIcon; hue: number }> = {
  question: { Icon: CircleHelp, hue: 215 },
  critique_request: { Icon: PenLine, hue: 330 },
  expert_wanted: { Icon: UserSearch, hue: 262 },
  resource: { Icon: BookMarked, hue: 175 },
  discussion: { Icon: MessagesSquare, hue: 45 },
  retro: { Icon: Repeat2, hue: 28 },
  update: { Icon: Megaphone, hue: 150 },
};

export default function NewThreadForm({
  projectId,
  slug,
  defaultType,
  defaultWanted,
  defaultLens,
  disclaimer,
  isTeam,
  restriction,
}: {
  projectId: string;
  slug: string;
  defaultType: string;
  defaultWanted: string[];
  defaultLens: string;
  disclaimer: string;
  isTeam: boolean;
  restriction?: Restriction | null;
}) {
  const titleId = useId();
  const promptId = useId();
  const templates = THREAD_TEMPLATES.filter((t) => !t.teamOnly || isTeam);
  const initialType = templates.some((t) => t.kind === defaultType) ? defaultType : 'question';

  const [type, setType] = useState(initialType);
  const [title, setTitle] = useState(
    initialType === 'expert_wanted' && defaultWanted.length > 0
      ? `Looking for a ${defaultWanted.map((w) => getDiscipline(w).short.toLowerCase()).join(' / ')} perspective`
      : ''
  );
  const [body, setBody] = useState(templateFor(initialType).body);
  const [lens, setLens] = useState(defaultLens);
  const [wanted, setWanted] = useState<string[]>(defaultWanted);
  const [ack, setAck] = useState(false);

  const [state, action, pending] = useActionState(
    (prev: ForumState, fd: FormData) => createThread(prev, fd),
    {}
  );

  const template = templateFor(type);

  function pickType(next: string) {
    // Swap the starter text only if the person has not written anything of their own.
    const prevTemplate = templateFor(type).body;
    if (!body.trim() || body === prevTemplate) setBody(templateFor(next).body);
    setType(next);
  }

  function toggleWanted(slugValue: string) {
    setWanted((w) =>
      w.includes(slugValue) ? w.filter((s) => s !== slugValue) : w.length >= 3 ? w : [...w, slugValue]
    );
  }

  if (restriction) {
    return (
      <Alert kind="warning" title={restrictionTitle(restriction)}>
        {RESTRICTION_BODY}
      </Alert>
    );
  }

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="type" value={type} />

      <fieldset>
        <legend className="t-h4">What kind of thread is this?</legend>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {templates.map((t) => {
            const art = TYPE_ART[t.kind] ?? TYPE_ART.discussion;
            const on = type === t.kind;
            return (
              <label
                key={t.kind}
                style={{ ['--lens-h' as string]: art.hue } as React.CSSProperties}
                className={cn(
                  'lift flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                  on ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-border bg-card hover:border-ring/60'
                )}
              >
                <input
                  type="radio"
                  name="type_choice"
                  value={t.kind}
                  checked={on}
                  onChange={() => pickType(t.kind)}
                  className="sr-only"
                />
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--lens-h)_70%_92%)] text-[hsl(var(--lens-h)_55%_32%)] dark:bg-[hsl(var(--lens-h)_40%_20%)] dark:text-[hsl(var(--lens-h)_70%_80%)]">
                  <art.Icon aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 leading-snug">
                  <span className="block text-sm font-semibold">{t.label}</span>
                  <span className="block text-xs text-ink-2">{t.blurb}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor={titleId} className="text-sm font-semibold">
          Title
        </label>
        <input
          id={titleId}
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={FORUM_LIMITS.TITLE_MIN}
          maxLength={FORUM_LIMITS.TITLE_MAX}
          placeholder={template.titlePlaceholder}
          className="mt-2 min-h-12 w-full rounded-lg border border-input bg-background px-3.5 font-display text-lg font-semibold outline-none placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-ink-3 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        />
      </div>

      {type === 'expert_wanted' && (
        <fieldset>
          <legend className="text-sm font-semibold">
            Which lenses do you need? <span className="font-normal text-muted-foreground">Pick up to three.</span>
          </legend>
          <div className="relative mt-2 flex flex-wrap gap-2">
            {DISCIPLINES.map((d) => {
              const on = wanted.includes(d.slug);
              return (
                <label
                  key={d.slug}
                  className={cn(
                    'cursor-pointer rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    on ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                  )}
                >
                  <input
                    type="checkbox"
                    name="wanted"
                    value={d.slug}
                    checked={on}
                    onChange={() => toggleWanted(d.slug)}
                    className="sr-only"
                  />
                  <LensBadge slug={d.slug} size="md" className={on ? 'ring-2 ring-primary' : ''} />
                  {on && <span className="sr-only">(selected)</span>}
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            People with these lenses will see your ask first.
          </p>
        </fieldset>
      )}

      <LensSelect value={lens} onChange={setLens} describedBy={promptId} />
      <LensPrompt lens={lens} id={promptId} />

      <BodyEditor
        value={body}
        onChange={setBody}
        lens={lens}
        describedBy={promptId}
        rows={10}
        label="Details"
      />

      <DisclaimerAck lens={lens} disclaimer={disclaimer} checked={ack} onChange={setAck} />

      {state.error && (
        <Alert kind="danger" title="That did not post">
          {state.error} Your text is still here.
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-input pt-5">
        <Button type="submit" size="lg" loading={pending} leadingIcon={<Send aria-hidden />}>
          {pending ? 'Posting…' : lens === 'general' ? 'Start thread' : postButtonLabel(lens)}
        </Button>
        <Link href={`/projects/${slug}`} className="rounded-md px-2 py-2 text-sm text-ink-2 hover:text-foreground">
          Cancel
        </Link>
      </div>
    </form>
  );
}
