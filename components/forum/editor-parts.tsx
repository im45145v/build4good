'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Eye, Pencil, ShieldAlert } from 'lucide-react';
import { cn } from 'cn';
import PostBody from '@/components/forum/post-body';
import { LensIcon, lensStyle, LENS_CLASSES } from '@/components/forum/lens-badge';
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
  const id = useId();
  const d = getDiscipline(value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Speaking as
      </label>
      <span
        style={lensStyle(value)}
        className={cn('inline-flex items-center gap-1.5 rounded-lg border pl-2', LENS_CLASSES)}
      >
        <LensIcon slug={value} className="size-4" />
        <select
          id={id}
          name={name}
          value={value}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-10 cursor-pointer rounded-lg bg-transparent py-1 pr-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {LENS_OPTIONS.map((o) => (
            <option key={o.slug} value={o.slug} className="bg-background text-foreground">
              {o.slug === 'general' ? 'General (no lens)' : o.label}
            </option>
          ))}
        </select>
      </span>
      <span className="sr-only">Current lens: {d.label}</span>
    </div>
  );
}

export function LensPrompt({ lens, id }: { lens: string; id: string }) {
  return (
    <p id={id} className="text-sm text-muted-foreground">
      {lensPrompt(lens)}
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
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="flex items-start gap-2 font-medium">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        Share as a peer. This is general input, not formal advice.
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{disclaimer}</p>
      <label htmlFor={id} className="mt-2 flex min-h-9 items-start gap-2">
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

/** Textarea with Write/Preview, sentence-stem chips and a Ctrl/Cmd+Enter shortcut. */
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
      'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors',
      active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
    );

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <div className="flex gap-1" role="group" aria-label="Editor mode">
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
        className="mt-1.5 min-h-28 w-full resize-y rounded-xl border border-border/70 bg-background px-3 py-2 text-[15px] leading-relaxed outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
      />
      {preview && (
        <div className="mt-1.5 min-h-28 rounded-xl border border-dashed border-border bg-card/40 px-3 py-2">
          {value.trim() ? (
            <PostBody text={value} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
          )}
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        {showStems ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sentence starters">
            {lensStems(lens).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => insertStem(s)}
                className="min-h-8 rounded-full border border-border/70 px-2.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <span
          className={cn('text-xs tabular-nums', remaining < 200 ? 'text-destructive' : 'text-muted-foreground')}
          aria-live="off"
        >
          {remaining.toLocaleString('en')} left
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Supports **bold**, *italic*, `code`, lists and links. Mention people with @handle. Ctrl or Cmd + Enter posts.
      </p>
    </div>
  );
}
