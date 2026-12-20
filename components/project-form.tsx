'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Clock, History, Lightbulb, Plus, Send, Sparkles } from 'lucide-react';
import { cn } from 'cn';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { Chip } from '@/components/ui/chip';
import { ProgressBar } from '@/components/ui/meter';
import { Card } from '@/components/ui/card';
import { LensIcon, LENS_CLASSES, lensStyle } from '@/components/brand/lens-icons';
import ProjectCard, { type ProjectCardData } from '@/components/project-card';
import { createProject, requestTag, type ActionState } from '@/lib/actions/projects';
import { MAX_PROJECT_TAGS, type CuratedTag } from '@/lib/tags';
import { LIMITS, REPO_UPVOTE_THRESHOLD } from '@/lib/constants';
import { DISCIPLINES } from '@/lib/disciplines';

const DRAFT_KEY = 'b4g:draft:new-project';

type Draft = {
  title: string;
  summary: string;
  body: string;
  tags: string[];
  help: string[];
  repo?: string;
  discord?: string;
};

// Prompts that gently structure the long description. Clicking one adds a short heading to the details.
const BODY_PROMPTS = [
  { label: 'Who it helps', text: 'Who it helps:\n' },
  { label: 'What exists today', text: 'What exists today:\n' },
  { label: 'Smallest first version', text: 'Smallest first version:\n' },
  { label: 'What could go wrong', text: 'What could go wrong:\n' },
];

const EXAMPLES = [
  {
    title: 'Step-free routes for wheelchair users',
    summary:
      'A shared map of ramps, lifts and blocked kerbs, so people who use wheels can plan a trip without surprises. Volunteers add what they see; transit staff get a monthly report.',
  },
  {
    title: 'A plain-language tenant rights helper',
    summary:
      'Answer five questions and get a short, readable summary of what a renter can ask a landlord for in their city, with a letter template. Needs a lawyer to check the wording.',
  },
];

function Step({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="grid min-w-0 gap-5 border-0 p-0 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-x-5">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden className="flex items-start gap-3 sm:flex-col sm:items-center">
        <span className="t-num flex size-8 shrink-0 items-center justify-center rounded-full bg-marker text-sm font-bold text-marker-foreground ring-1 ring-marker-foreground/15">
          {n}
        </span>
        <span className="hidden w-px flex-1 bg-border sm:block" />
        <span className="t-h4 sm:hidden">{title}</span>
      </div>
      <div className="grid min-w-0 gap-5 pb-2">
        <div className="hidden gap-1 sm:grid">
          <h2 className="t-h3" aria-hidden>
            {title}
          </h2>
          {hint && <p className="t-small text-ink-2">{hint}</p>}
        </div>
        {hint && <p className="t-small -mt-2 text-ink-2 sm:hidden">{hint}</p>}
        {children}
      </div>
    </fieldset>
  );
}

function Counter({ value, max, id }: { value: number; max: number; id: string }) {
  const over = value > max;
  return (
    <span id={id} className={cn('t-num t-caption', over ? 'font-semibold text-destructive' : 'text-ink-3')}>
      {value.toLocaleString('en')} / {max.toLocaleString('en')}
    </span>
  );
}

function Labeled({
  label,
  htmlFor,
  required,
  counter,
  meter,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  counter?: { value: number; max: number };
  meter?: boolean;
  hint?: React.ReactNode;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold">
          {label}
          {required ? (
            <span aria-hidden className="ml-0.5 text-destructive">
              *
            </span>
          ) : (
            <span className="ml-1.5 font-normal text-ink-3">optional</span>
          )}
        </label>
        {counter && <Counter {...counter} id={`${htmlFor}-count`} />}
      </div>
      {children}
      {counter && meter && (
        <ProgressBar
          value={Math.min(counter.value, counter.max)}
          max={counter.max}
          size="sm"
          label={`${label} length`}
          tone={counter.value > counter.max ? 'danger' : counter.value > counter.max * 0.9 ? 'marker' : 'primary'}
        />
      )}
      {hint && <p className={cn('text-[0.8125rem]', error ? 'text-destructive' : 'text-ink-3')}>{hint}</p>}
    </div>
  );
}

export default function ProjectForm({ tags }: { tags: CuratedTag[] }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createProject, {});

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [helpNeeded, setHelpNeeded] = useState<string[]>([]);
  const [helpDraft, setHelpDraft] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [repo, setRepo] = useState('');
  const [discord, setDiscord] = useState('');
  const [pendingDraft, setPendingDraft] = useState<Draft | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const hydrated = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const [tagLabel, setTagLabel] = useState('');
  const [tagMessage, setTagMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tagPending, startTagRequest] = useTransition();

  // Look for a saved draft once on mount; offer to restore it.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Draft;
        if (draft.title || draft.summary || draft.body) setPendingDraft(draft); // eslint-disable-line react-hooks/set-state-in-effect
      }
    } catch {
      /* ignore corrupt draft */
    }
    hydrated.current = true;
  }, []);

  // Debounced autosave (skipped while a draft restore prompt is showing).
  useEffect(() => {
    if (!hydrated.current || pendingDraft || pending) return;
    const handle = window.setTimeout(() => {
      try {
        if (!title && !summary && !body) {
          window.localStorage.removeItem(DRAFT_KEY);
          setSavedAt(null);
          return;
        }
        const draft: Draft = { title, summary, body, tags: selectedTags, help: helpNeeded, repo, discord };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        setSavedAt(Date.now());
      } catch {
        /* storage unavailable */
      }
    }, 600);
    return () => window.clearTimeout(handle);
  }, [title, summary, body, selectedTags, helpNeeded, repo, discord, pendingDraft, pending, state]);

  // Move focus to the error so screen readers announce it and sighted users see it.
  useEffect(() => {
    if (state?.error) errorRef.current?.focus();
  }, [state]);

  function restoreDraft() {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title ?? '');
    setSummary(pendingDraft.summary ?? '');
    setBody(pendingDraft.body ?? '');
    setRepo(pendingDraft.repo ?? '');
    setDiscord(pendingDraft.discord ?? '');
    setSelectedTags(Array.isArray(pendingDraft.tags) ? pendingDraft.tags.slice(0, MAX_PROJECT_TAGS) : []);
    setHelpNeeded(Array.isArray(pendingDraft.help) ? pendingDraft.help : []);
    setPendingDraft(null);
  }

  function discardDraft() {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setPendingDraft(null);
  }

  function toggleTag(slug: string) {
    setSelectedTags((current) => {
      if (current.includes(slug)) return current.filter((item) => item !== slug);
      if (current.length >= MAX_PROJECT_TAGS) return current;
      return [...current, slug];
    });
  }

  function toggleHelp(value: string) {
    setHelpNeeded((current) => {
      if (current.includes(value)) return current.filter((v) => v !== value);
      if (current.length >= LIMITS.HELP_NEEDED_MAX_ITEMS) return current;
      return [...current, value];
    });
  }

  function addHelp() {
    const value = helpDraft.trim().slice(0, LIMITS.HELP_NEEDED_ITEM_MAX);
    if (value && !helpNeeded.includes(value) && helpNeeded.length < LIMITS.HELP_NEEDED_MAX_ITEMS) {
      setHelpNeeded((current) => [...current, value]);
    }
    setHelpDraft('');
  }

  function addPrompt(text: string) {
    setBody((current) => (current && !current.endsWith('\n') ? `${current}\n\n${text}` : `${current}${text}`));
    bodyRef.current?.focus();
  }

  function submitTagRequest() {
    const label = tagLabel.trim();
    if (!label) return;
    startTagRequest(async () => {
      const formData = new FormData();
      formData.set('label', label);
      const result = await requestTag({}, formData);
      const text = result?.message ?? result?.error ?? '';
      setTagMessage(text ? { ok: Boolean(result?.ok), text } : null);
      if (result?.ok) setTagLabel('');
    });
  }

  const tagLookup = new Map(tags.map((tag) => [tag.slug, tag.label]));
  const lensShorts = new Map(DISCIPLINES.map((d) => [d.short, d.slug]));
  const customHelp = helpNeeded.filter((h) => !lensShorts.has(h));

  const error = state?.error;
  const isSlow = Boolean(error && /^slow down/i.test(error));
  const errField = !error || isSlow ? null : /title/i.test(error) ? 'title' : /summary/i.test(error) ? 'summary' : /description/i.test(error) ? 'body' : /repo|url/i.test(error) ? 'repo' : null;

  const previewData: ProjectCardData = {
    slug: '',
    title: title.trim() || 'Your idea title',
    summary: summary.trim() || 'Your summary appears here as you type. Say who it helps and what changes for them.',
    status: 'idea',
    upvote_count: 0,
    featured: false,
    help_needed: helpNeeded,
    project_tags: selectedTags.map((slug) => ({ tags: { slug, label: tagLookup.get(slug) ?? slug } })),
  };
  const preview = (
    <div inert aria-hidden className="pointer-events-none select-none">
      <ProjectCard project={previewData} />
    </div>
  );

  const readiness = [
    { ok: title.trim().length >= LIMITS.TITLE_MIN, label: 'A title' },
    { ok: summary.trim().length > 0, label: 'A summary' },
    { ok: helpNeeded.length > 0, label: 'Kinds of help' },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10">
      <form
        action={formAction}
        onSubmit={() => {
          // Posting succeeds with a redirect; on failure the autosave effect re-saves the draft when the error state arrives.
          try {
            window.localStorage.removeItem(DRAFT_KEY);
          } catch {
            /* ignore */
          }
        }}
        className="grid min-w-0 gap-6"
      >
        {pendingDraft && (
          <Alert
            kind="info"
            title="You have an unfinished draft"
            action={
              <span className="flex gap-2">
                <Button type="button" size="sm" onClick={restoreDraft} leadingIcon={<History aria-hidden />}>
                  Restore
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={discardDraft}>
                  Discard
                </Button>
              </span>
            }
          >
            {pendingDraft.title ? <>“{pendingDraft.title}”, saved on this device.</> : 'Saved on this device.'}
          </Alert>
        )}

        {/* Mobile preview */}
        <details className="group rounded-xl border border-border bg-card lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <Sparkles aria-hidden className="size-4 text-primary" />
              Preview your card
            </span>
            <ChevronDown aria-hidden className="size-4 text-ink-3 transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-dashed border-input p-4">{preview}</div>
        </details>

        <Card className="grid gap-9 p-5 sm:p-8">
          <Step n={1} title="The idea" hint="Plain words. What changes for people if this exists?">
            <Labeled
              label="Title"
              htmlFor="title"
              required
              counter={{ value: title.length, max: LIMITS.TITLE_MAX }}
              hint={errField === 'title' ? error : 'A short, human name. Say what it does, not what it is built with.'}
              error={errField === 'title'}
            >
              <Input
                id="title"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Step-free routes for wheelchair users"
                required
                aria-invalid={errField === 'title' || undefined}
                aria-describedby="title-count"
              />
            </Labeled>
            <Labeled
              label="Summary"
              htmlFor="summary"
              required
              meter
              counter={{ value: summary.length, max: LIMITS.SUMMARY_MAX }}
              hint={errField === 'summary' ? error : 'The one-paragraph version. Who is it for, and what is different once it exists?'}
              error={errField === 'summary'}
            >
              <Textarea
                id="summary"
                name="summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={4}
                required
                aria-invalid={errField === 'summary' || undefined}
                aria-describedby="summary-count"
                placeholder="A shared map of ramps, lifts and blocked kerbs, so people who use wheels can plan a trip without surprises."
              />
            </Labeled>
            {!title && !summary && (
              <div className="grid gap-2 rounded-xl border border-dashed border-input bg-sunken px-4 py-3">
                <p className="t-small inline-flex items-center gap-1.5 font-semibold">
                  <Lightbulb aria-hidden className="size-4 text-marker-foreground" />
                  Stuck? Start from an example
                </p>
                <div className="flex flex-wrap gap-2">
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex.title}
                      type="button"
                      onClick={() => {
                        setTitle(ex.title);
                        setSummary(ex.summary);
                      }}
                      className="rounded-md border border-input bg-card px-2.5 py-1.5 text-left text-sm text-ink-2 transition-colors hover:border-ring hover:text-foreground"
                    >
                      {ex.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Step>

          <Step n={2} title="The details" hint="Optional, but ideas with context get far more replies.">
            <Labeled
              label="Details"
              htmlFor="body"
              meter
              counter={{ value: body.length, max: LIMITS.BODY_MAX }}
              hint={errField === 'body' ? error : 'Supports **bold**, *italic*, `code` and - lists. Add a prompt below to structure it.'}
              error={errField === 'body'}
            >
              <Textarea
                ref={bodyRef}
                id="body"
                name="body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={8}
                aria-invalid={errField === 'body' || undefined}
                aria-describedby="body-count"
                placeholder="Context, constraints, prior art. What have you already tried or talked to people about?"
              />
            </Labeled>
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-caption text-ink-3">Add a prompt</span>
              {BODY_PROMPTS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => addPrompt(p.text)}
                  className="inline-flex items-center gap-1 rounded-full border border-input px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:border-ring hover:bg-sunken hover:text-foreground"
                >
                  <Plus aria-hidden className="size-3" />
                  {p.label}
                </button>
              ))}
            </div>
          </Step>

          <Step n={3} title="Who could help" hint="Which angles does this need? Pick a lens, or add something specific.">
            <div role="group" aria-label="Lenses that could help" className="flex flex-wrap gap-2">
              {DISCIPLINES.map((d) => {
                const on = helpNeeded.includes(d.short);
                const full = !on && helpNeeded.length >= LIMITS.HELP_NEEDED_MAX_ITEMS;
                return (
                  <button
                    key={d.slug}
                    type="button"
                    style={lensStyle(d.slug)}
                    aria-pressed={on}
                    disabled={full}
                    title={d.label}
                    onClick={() => toggleHelp(d.short)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-[transform,box-shadow,background-color] focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
                      on
                        ? 'border-transparent bg-[hsl(var(--lens-h)_55%_32%)] text-white shadow-sm dark:bg-[hsl(var(--lens-h)_70%_80%)] dark:text-[hsl(var(--lens-h)_45%_12%)]'
                        : cn(LENS_CLASSES, 'hover:-translate-y-px hover:shadow-sm')
                    )}
                  >
                    {on ? <Check aria-hidden className="size-3.5" /> : <LensIcon slug={d.slug} className="size-3.5" />}
                    {d.short}
                  </button>
                );
              })}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="help-draft" className="text-sm font-semibold">
                Something more specific <span className="font-normal text-ink-3">optional</span>
              </label>
              <div className="flex gap-2">
                <Input
                  id="help-draft"
                  value={helpDraft}
                  maxLength={LIMITS.HELP_NEEDED_ITEM_MAX}
                  onChange={(e) => setHelpDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addHelp();
                    }
                  }}
                  placeholder="Press Enter to add, for example Tenant lawyer"
                  className="max-w-sm"
                />
                <Button type="button" variant="outline" onClick={addHelp} leadingIcon={<Plus aria-hidden />} disabled={!helpDraft.trim()}>
                  Add
                </Button>
              </div>
            </div>
            {customHelp.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Specific help you asked for">
                {customHelp.map((item) => (
                  <li key={item}>
                    <Chip tone="primary" onRemove={() => toggleHelp(item)}>
                      {item}
                    </Chip>
                  </li>
                ))}
              </ul>
            )}
            <p className="t-caption text-ink-3">
              <span className="t-num">{helpNeeded.length}</span> of {LIMITS.HELP_NEEDED_MAX_ITEMS} kinds of help.
            </p>
            {helpNeeded.map((item) => (
              <input key={item} type="hidden" name="help_needed" value={item} />
            ))}
          </Step>

          <Step n={4} title="Topics" hint={`Up to ${MAX_PROJECT_TAGS}. They help the right people find your idea.`}>
            <div role="group" aria-label="Topics" className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const active = selectedTags.includes(tag.slug);
                const full = !active && selectedTags.length >= MAX_PROJECT_TAGS;
                return (
                  <button
                    key={tag.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag.slug)}
                    disabled={full}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none',
                      active
                        ? 'border-primary/40 bg-primary-soft font-medium text-primary-soft-foreground'
                        : 'border-input text-ink-2 hover:border-ring hover:text-foreground',
                      full && 'cursor-not-allowed opacity-40'
                    )}
                  >
                    {active ? <Check aria-hidden className="size-3.5" /> : <span aria-hidden className="text-ink-3">#</span>}
                    {tag.label}
                  </button>
                );
              })}
            </div>
            <p className="t-caption text-ink-3">
              <span className="t-num">{selectedTags.length}</span> of {MAX_PROJECT_TAGS} selected.
            </p>
            {selectedTags.map((slug) => (
              <input key={slug} type="hidden" name="tags" value={slug} />
            ))}
            <div className="grid gap-1.5 rounded-xl border border-dashed border-input bg-sunken px-4 py-3">
              <label htmlFor="tag-request" className="text-sm font-semibold">
                Missing a topic?
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  id="tag-request"
                  value={tagLabel}
                  maxLength={LIMITS.TAG_LABEL_MAX}
                  onChange={(e) => setTagLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitTagRequest();
                    }
                  }}
                  placeholder="Suggest a new one"
                  className="max-w-64"
                />
                <Button type="button" variant="outline" onClick={submitTagRequest} loading={tagPending} disabled={!tagLabel.trim()} leadingIcon={<Send aria-hidden />}>
                  Request this tag
                </Button>
              </div>
              {tagMessage && (
                <p role="status" className={cn('text-[0.8125rem]', tagMessage.ok ? 'text-success' : 'text-destructive')}>
                  {tagMessage.text}
                </p>
              )}
            </div>
          </Step>

          <Step n={5} title="Links" hint="Both optional. You can add or change these later.">
            <div className="grid gap-5 sm:grid-cols-2">
              <Labeled
                label="Existing repository"
                htmlFor="existing_repo_url"
                hint={errField === 'repo' ? error : 'Already started? Link it so builders can jump in.'}
                error={errField === 'repo'}
              >
                <Input
                  id="existing_repo_url"
                  name="existing_repo_url"
                  type="url"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  aria-invalid={errField === 'repo' || undefined}
                  placeholder="https://github.com/you/idea"
                />
              </Labeled>
              <Labeled label="Discord channel" htmlFor="discord_channel_request" hint="Say what a channel would be for. A moderator will set it up.">
                <Input
                  id="discord_channel_request"
                  name="discord_channel_request"
                  value={discord}
                  maxLength={LIMITS.DISCORD_REQUEST_MAX}
                  onChange={(e) => setDiscord(e.target.value)}
                  placeholder="Where volunteers can coordinate"
                />
              </Labeled>
            </div>
          </Step>
        </Card>

        <div ref={errorRef} tabIndex={-1} className="outline-none empty:hidden">
          {error &&
            (isSlow ? (
              <Alert kind="warning" title="You are posting fast">
                <span className="inline-flex items-start gap-1.5">
                  <Clock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    {error} Your draft is saved on this device. Try again in a minute.
                  </span>
                </span>
              </Alert>
            ) : (
              <Alert kind="danger" title="That did not post">
                {error} Your text is still here.
              </Alert>
            ))}
        </div>

        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-md backdrop-blur sm:static sm:bottom-auto sm:bg-transparent sm:px-0 sm:shadow-none sm:backdrop-blur-none sm:border-0 md:py-2">
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-ink-2" aria-label="Before you post">
            {readiness.map((r) => (
              <li key={r.label} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn('flex size-4 items-center justify-center rounded-full ring-1 ring-inset', r.ok ? 'bg-success text-white ring-success' : 'ring-input')}
                >
                  {r.ok && <Check className="size-3" />}
                </span>
                {r.label}
                <span className="sr-only">{r.ok ? 'done' : 'not yet'}</span>
              </li>
            ))}
            {savedAt && (
              <li className="inline-flex items-center gap-1 text-ink-3" role="status">
                <Check aria-hidden className="size-3.5" /> Draft saved on this device
              </li>
            )}
          </ul>
          <div className="flex items-center gap-2">
            <Link href="/" className={buttonVariants({ variant: 'ghost' })}>
              Cancel
            </Link>
            <Button type="submit" size="lg" loading={pending} leadingIcon={<Plus aria-hidden />}>
              {pending ? 'Posting…' : 'Post idea'}
            </Button>
          </div>
        </div>
      </form>

      <aside className="hidden lg:block">
        <div className="sticky top-24 grid gap-4">
          <div className="flex items-baseline justify-between">
            <h2 className="t-h4">Live preview</h2>
            <span className="t-caption text-ink-3">How it looks in the directory</span>
          </div>
          {preview}
          <Card variant="sunken" className="grid gap-2 p-4">
            <p className="t-small font-semibold">What happens next</p>
            <ul className="t-small grid list-disc gap-1.5 pl-4 text-ink-2 marker:text-ink-3">
              <li>Your idea starts as an Idea and opens for replies.</li>
              <li>At <span className="t-num">{REPO_UPVOTE_THRESHOLD}</span> upvotes it moves on to needing a repository.</li>
              <li>People with the lenses you picked get a nudge.</li>
            </ul>
          </Card>
        </div>
      </aside>
    </div>
  );
}
