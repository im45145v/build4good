'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Eye, Lightbulb, Pencil, ShieldAlert } from 'lucide-react';
import { cn } from 'cn';
import PostBody from '@/components/forum/post-body';
import { lensStyle } from '@/components/forum/lens-badge';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { lensNeedsDisclaimer, lensPrompt, lensStems } from '@/lib/forum/lens';
import { DISCIPLINES, GENERAL_LENS, getDiscipline } from '@/lib/disciplines';
import { FORUM_LIMITS } from '@/lib/forum/types';

export const LENS_OPTIONS = [GENERAL_LENS, ...DISCIPLINES];

/** Draft persistence per key. Loaded after mount so server and client markup match. */
export function useDraft(key: string | null) {
  const [value, setValue] = useState('');
  const loaded = useRef(false);

  useEffect(() => {
    if (!key) return;
    try {
      const saved = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after hydration
      if (saved) setValue(saved);
    } catch {
      /* storage unavailable (private mode): drafts just do not persist */
    }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!key || !loaded.current) return;
    const t = window.setTimeout(() => {
      try {
        if (value) window.localStorage.setItem(key, value);
        else window.localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [key, value]);

  return [value, setValue] as const;
}

/** "Speaking as": the lens picker, as selectable chips (native radios, so it posts without JS). */
export function LensSelect({
  value,
  onChange,
  name = 'lens',
  describedBy,
}: {
  value: string;
  onChange: (slug: string) => void;
  name?: string;
  describedBy?: string;
}) {
  const d = getDiscipline(value);
  return (
    <fieldset aria-describedby={describedBy} className="min-w-0">
      <legend className="text-sm font-semibold">
        Speaking as <span className="font-normal text-ink-2">· {d.slug === 'general' ? 'General (no lens)' : d.label}</span>
      </legend>
      <div className="relative -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible [scrollbar-width:none]">
        {LENS_OPTIONS.map((o) => {
          const on = o.slug === value;
          return (
            <label
              key={o.slug}
              style={lensStyle(o.slug)}
              className={cn(
                'inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border pl-1 pr-3 text-[0.8125rem] font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none',
                on
                  ? 'border-transparent bg-[hsl(var(--lens-h)_55%_32%)] text-white dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]'
                  : 'border-input bg-card text-foreground/85 hover:border-[hsl(var(--lens-h)_55%_32%/0.5)]'
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.slug}
                checked={on}
                onChange={() => onChange(o.slug)}
                className="sr-only"
              />
              <LensGlyph slug={o.slug} size={26} />
              {o.slug === 'general' ? 'General' : o.short}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The per-lens prompt: a tinted callout that tells you what this angle is good for. */
export function LensPrompt({ lens, id }: { lens: string; id: string }) {
  return (
    <p
      id={id}
      style={lensStyle(lens)}
      className="flex items-start gap-2.5 rounded-lg border border-dashed border-[hsl(var(--lens-h)_55%_32%/0.4)] bg-[hsl(var(--lens-h)_70%_96%)] px-3 py-2.5 text-sm leading-snug text-foreground/90 dark:border-[hsl(var(--lens-h)_70%_80%/0.35)] dark:bg-[hsl(var(--lens-h)_40%_14%)]"
    >
      <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-[hsl(var(--lens-h)_55%_32%)] dark:text-[hsl(var(--lens-h)_70%_80%)]" />
      <span>
        <span className="font-semibold">A prompt from this lens. </span>
        {lensPrompt(lens)}
      </span>
    </p>
  );
}

export function DisclaimerAck({
  lens,
  disclaimer,
  checked,
  onChange,
}: {
  lens: string;
  disclaimer: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  if (!lensNeedsDisclaimer(lens)) return null;
  return (
    <div className="rounded-lg border border-warning/35 bg-warning-soft p-3.5 text-sm">
      <p className="flex items-start gap-2 font-semibold text-warning">
        <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        Share as a peer. This is general input, not formal advice.
      </p>
      <p className="mt-1 text-xs leading-relaxed text-foreground/80">{disclaimer}</p>
      <label htmlFor={id} className="mt-2 flex min-h-9 cursor-pointer items-start gap-2.5">
        <input
          id={id}
          type="checkbox"
          name="ack"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>I understand this is peer input, not professional advice.</span>
      </label>
    </div>
  );
}

/** Textarea with Write/Preview, sentence-stem chips, a character counter and a Ctrl/Cmd+Enter shortcut. */
export function BodyEditor({
  value,
  onChange,
  lens,
  describedBy,
  rows = 5,
  label = 'Your message',
  showStems = true,
  textareaRef,
  required = true,
}: {
  value: string;
  onChange: (v: string) => void;
  lens: string;
  describedBy?: string;
  rows?: number;
  label?: string;
  showStems?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  required?: boolean;
}) {
  const id = useId();
  const [preview, setPreview] = useState(false);
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = textareaRef ?? ownRef;
  const remaining = FORUM_LIMITS.BODY_MAX - value.length;

  function insertStem(stem: string) {
    const sep = value && !value.endsWith('\n') ? '\n\n' : '';
    onChange(`${value}${sep}${stem} `);
    window.setTimeout(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 0);
  }

  const tab = (active: boolean) =>
    cn(
      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
      active ? 'bg-card text-foreground shadow-xs ring-1 ring-border' : 'text-ink-2 hover:text-foreground'
    );

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <div className="flex gap-0.5 rounded-lg bg-sunken p-0.5 ring-1 ring-border/60" role="group" aria-label="Editor mode">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={tab(!preview)}>
            <Pencil className="size-3.5" aria-hidden /> Write
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={tab(preview)}>
            <Eye className="size-3.5" aria-hidden /> Preview
          </button>
        </div>
      </div>

      <textarea
        ref={ref}
        id={id}
        name="body"
        value={value}
        hidden={preview}
        required={required}
        rows={rows}
        maxLength={FORUM_LIMITS.BODY_MAX}
        aria-describedby={describedBy}
        placeholder={lensPrompt(lens)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        className="mt-2 min-h-28 w-full resize-y rounded-lg border border-input bg-background px-3.5 py-3 text-[0.9375rem] leading-relaxed outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      />
      {preview && (
        <div className="mt-2 min-h-28 rounded-lg border border-dashed border-input bg-sunken/60 px-3.5 py-3">
          {value.trim() ? (
            <PostBody text={value} />
          ) : (
            <p className="text-sm text-ink-2">Nothing to preview yet. Write a few lines and they will show up here.</p>
          )}
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {showStems ? (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sentence starters">
            <span className="text-xs text-ink-2">Start with</span>
            {lensStems(lens).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => insertStem(s)}
                className="min-h-7 rounded-full border border-dashed border-input bg-card px-2.5 text-xs text-ink-2 transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <span
          className={cn('ml-auto text-xs t-num', remaining < 200 ? 'font-semibold text-destructive' : 'text-ink-3')}
          aria-live="off"
        >
          {remaining.toLocaleString('en')} left
        </span>
      </div>
      <p className="mt-1.5 text-xs text-ink-3">
        Supports **bold**, *italic*, `code`, lists and links. Mention people with @handle. Ctrl or Cmd + Enter posts.
      </p>
    </div>
  );
}
