'use client';

import Link from 'next/link';
import { useActionState, useId, useState } from 'react';
import { Send } from 'lucide-react';
import { cn } from 'cn';
import { createThread, type ForumState } from '@/lib/actions/forum';
import { THREAD_TEMPLATES, templateFor } from '@/lib/forum/templates';
import { postButtonLabel } from '@/lib/forum/lens';
import { DISCIPLINES, getDiscipline } from '@/lib/disciplines';
import { FORUM_LIMITS } from '@/lib/forum/types';
import { BodyEditor, DisclaimerAck, LensPrompt, LensSelect } from '@/components/forum/editor-parts';
import LensBadge from '@/components/forum/lens-badge';

export default function NewThreadForm({
  projectId,
  slug,
  defaultType,
  defaultWanted,
  defaultLens,
  disclaimer,
  isTeam,
}: {
  projectId: string;
  slug: string;
  defaultType: string;
  defaultWanted: string[];
  defaultLens: string;
  disclaimer: string;
  isTeam: boolean;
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

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="type" value={type} />

      <fieldset>
        <legend className="text-sm font-medium">What kind of thread is this?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {templates.map((t) => (
            <label
              key={t.kind}
              className={cn(
                'flex min-h-16 cursor-pointer flex-col justify-center rounded-xl border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                type === t.kind ? 'border-primary/60 bg-primary/10' : 'border-border/70 hover:border-primary/40'
              )}
            >
              <input
                type="radio"
                name="type_choice"
                value={t.kind}
                checked={type === t.kind}
                onChange={() => pickType(t.kind)}
                className="sr-only"
              />
              <span className="text-sm font-semibold">{t.label}</span>
              <span className="text-xs text-muted-foreground">{t.blurb}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={titleId} className="text-sm font-medium">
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
          className="mt-1.5 min-h-11 w-full rounded-xl border border-border/70 bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
        />
      </div>

      {type === 'expert_wanted' && (
        <fieldset>
          <legend className="text-sm font-medium">
            Which lenses do you need? <span className="font-normal text-muted-foreground">Pick up to three.</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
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

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          <Send className="size-4" aria-hidden />
          {pending ? 'Posting…' : lens === 'general' ? 'Start thread' : postButtonLabel(lens)}
        </button>
        <Link href={`/projects/${slug}`} className="min-h-11 py-2.5 text-sm text-muted-foreground hover:text-foreground">
          Cancel
        </Link>
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error} Your text is still here.
          </p>
        )}
      </div>
    </form>
  );
}
