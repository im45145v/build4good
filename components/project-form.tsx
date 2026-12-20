'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Check, Clock, History, Plus, Send, X } from 'lucide-react';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import TagBadge from '@/components/tag-badge';
import {
  createProject,
  requestTag,
  type ActionState,
} from '@/lib/actions/projects';
import { MAX_PROJECT_TAGS, type CuratedTag } from '@/lib/tags';

const DRAFT_KEY = 'b4g:draft:new-project';
const BODY_MAX = 5000;
const TITLE_MAX = 120;

type Draft = {
  title: string;
  summary: string;
  body: string;
  tags: string[];
  help: string[];
};

const textareaClass =
  'w-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring';

export default function ProjectForm({ tags }: { tags: CuratedTag[] }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createProject,
    {}
  );

  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [helpNeeded, setHelpNeeded] = useState<string[]>([]);
  const [helpDraft, setHelpDraft] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [pendingDraft, setPendingDraft] = useState<Draft | null>(null);
  const hydrated = useRef(false);

  const [tagLabel, setTagLabel] = useState('');
  const [tagMessage, setTagMessage] = useState('');
  const [tagPending, startTagRequest] = useTransition();

  // Look for a saved draft once on mount; offer to restore it.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Draft;
        if (draft.title || draft.summary || draft.body)
          setPendingDraft(draft); // eslint-disable-line react-hooks/set-state-in-effect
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
          return;
        }
        const draft: Draft = {
          title,
          summary,
          body,
          tags: selectedTags,
          help: helpNeeded,
        };
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        /* storage unavailable */
      }
    }, 600);
    return () => window.clearTimeout(handle);
  }, [title, summary, body, selectedTags, helpNeeded, pendingDraft, pending, state]);

  function restoreDraft() {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title ?? '');
    setSummary(pendingDraft.summary ?? '');
    setBody(pendingDraft.body ?? '');
    setSelectedTags(
      Array.isArray(pendingDraft.tags)
        ? pendingDraft.tags.slice(0, MAX_PROJECT_TAGS)
        : []
    );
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

  function addHelp() {
    const value = helpDraft.trim();
    if (!value || helpNeeded.includes(value)) {
      setHelpDraft('');
      return;
    }
    setHelpNeeded((current) => [...current, value]);
    setHelpDraft('');
  }

  function submitTagRequest() {
    const label = tagLabel.trim();
    if (!label) return;
    startTagRequest(async () => {
      const formData = new FormData();
      formData.set('label', label);
      const result = await requestTag({}, formData);
      setTagMessage(result?.message ?? result?.error ?? '');
      if (result?.ok) setTagLabel('');
    });
  }

  const tagLookup = new Map(tags.map((tag) => [tag.slug, tag.label]));

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form
        action={formAction}
        onSubmit={() => {
          // Posting succeeds with a redirect; on failure the autosave effect
          // re-saves the draft when the error state arrives.
          try {
            window.localStorage.removeItem(DRAFT_KEY);
          } catch {
            /* ignore */
          }
        }}
        className="flex flex-col gap-6"
      >
        {pendingDraft && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <History className="size-4 text-primary" />
              You have an unfinished draft
              {pendingDraft.title ? `: “${pendingDraft.title}”` : ''}.
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                onClick={restoreDraft}
                className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/80"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={discardDraft}
                className="rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Discard
              </button>
            </span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="title">Title</Label>
            <span
              className={cn(
                'text-xs',
                title.length > TITLE_MAX
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              )}
            >
              {title.length}/{TITLE_MAX}
            </span>
          </div>
          <Input
            id="title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="A short, human name for the idea"
            required
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="summary">Summary</Label>
            <span
              className={cn(
                'text-xs',
                summary.length > 500
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              )}
            >
              {summary.length}/500
            </span>
          </div>
          <textarea
            id="summary"
            name="summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            maxLength={500}
            rows={3}
            required
            className={textareaClass}
            placeholder="The one-paragraph pitch — what changes for people if this exists?"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="body">Details</Label>
            <span
              className={cn(
                'text-xs',
                body.length > BODY_MAX
                  ? 'text-destructive'
                  : 'text-muted-foreground'
              )}
            >
              {body.length}/{BODY_MAX}
            </span>
          </div>
          <textarea
            id="body"
            name="body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={7}
            className={textareaClass}
            placeholder="Context, constraints, prior art… Supports **bold**, *italic*, `code` and - lists."
          />
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Label>Tags</Label>
            <span className="text-xs text-muted-foreground">
              {selectedTags.length}/{MAX_PROJECT_TAGS} selected
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => {
              const active = selectedTags.includes(tag.slug);
              const full =
                !active && selectedTags.length >= MAX_PROJECT_TAGS;
              return (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => toggleTag(tag.slug)}
                  disabled={full}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
                    active
                      ? 'border-primary/50 bg-primary/15 text-foreground'
                      : 'border-border/70 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    full && 'cursor-not-allowed opacity-40'
                  )}
                >
                  {active && <Check className="size-3.5 text-primary" />}
                  {tag.label}
                </button>
              );
            })}
          </div>
          {selectedTags.map((slug) => (
            <input key={slug} type="hidden" name="tags" value={slug} />
          ))}

          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Input
              value={tagLabel}
              onChange={(event) => setTagLabel(event.target.value)}
              placeholder="Missing a tag? Request one"
              className="h-8 max-w-64"
            />
            <button
              type="button"
              onClick={submitTagRequest}
              disabled={tagPending || !tagLabel.trim()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              <Send className="size-3.5" />
              Request tag
            </button>
            {tagMessage && (
              <span className="text-xs text-muted-foreground">{tagMessage}</span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <Label htmlFor="help-draft">Help needed</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="help-draft"
              value={helpDraft}
              onChange={(event) => setHelpDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addHelp();
                }
              }}
              placeholder="e.g. Backend, Design, Translation"
              className="h-8 max-w-64"
            />
            <button
              type="button"
              onClick={addHelp}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <Plus className="size-3.5" />
              Add
            </button>
          </div>
          {helpNeeded.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {helpNeeded.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() =>
                      setHelpNeeded((current) =>
                        current.filter((value) => value !== item)
                      )
                    }
                    aria-label={`Remove ${item}`}
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {helpNeeded.map((item) => (
            <input key={item} type="hidden" name="help_needed" value={item} />
          ))}
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="existing_repo_url">Existing repo (optional)</Label>
            <Input
              id="existing_repo_url"
              name="existing_repo_url"
              type="url"
              placeholder="https://github.com/…"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="discord_channel_request">
              Discord channel request (optional)
            </Label>
            <Input
              id="discord_channel_request"
              name="discord_channel_request"
              placeholder="What would a channel be for?"
            />
          </div>
        </div>

        {state?.error &&
          (/^slow down/i.test(state.error) ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200"
            >
              <Clock className="mt-0.5 size-4 shrink-0" />
              <span>
                {state.error}{' '}
                <span className="opacity-80">
                  Your draft is saved — you can try again in a moment.
                </span>
              </span>
            </p>
          ) : (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          ))}

        <div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-60"
          >
            <Plus className="size-4" />
            {pending ? 'Posting…' : 'Post idea'}
          </button>
        </div>
      </form>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Live preview
        </p>
        <article className="rounded-2xl border border-border/70 bg-card/50 p-5">
          <h3 className="font-heading text-lg font-semibold leading-snug">
            {title || 'Your idea title'}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {summary || 'Your summary will appear here as you type.'}
          </p>
          {selectedTags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedTags.map((slug) => (
                <TagBadge
                  key={slug}
                  slug={slug}
                  label={tagLookup.get(slug) ?? slug}
                />
              ))}
            </div>
          )}
          {helpNeeded.length > 0 && (
            <div className="mt-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Help needed
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {helpNeeded.map((item) => (
                  <span
                    key={item}
                    className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            New ideas start with status <span className="text-foreground">Idea</span>.
          </p>
        </article>
      </aside>
    </div>
  );
}