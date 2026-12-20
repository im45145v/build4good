import Link from 'next/link';
import { CheckCircle2, Gavel, Lock, MessageSquare, Pin } from 'lucide-react';
import { cn } from 'cn';
import { Avatar, AvatarStack } from '@/components/brand/avatar';
import { LensDots, LensGlyph } from '@/components/brand/lens-motifs';
import { relativeTime } from '@/components/project/time';
import { THREAD_TYPE_LABELS } from '@/lib/forum/templates';
import { personName, type ThreadRow } from '@/lib/forum/types';
import { getDiscipline } from '@/lib/disciplines';

export type ThreadParticipant = { id: string; name: string; avatar_url: string | null };

export type ThreadSummary = ThreadRow & {
  preview: string;
  opLens: string | null;
  lenses: string[]; // slugs of lenses that have posted in the thread
  participants?: ThreadParticipant[];
};

const chip = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold leading-5 [&_svg]:size-3';

/** A thread as a conversation row: lens glyph gutter, serif title, preview, who spoke and how it stands. */
export default function ThreadRow({ thread, slug }: { thread: ThreadSummary; slug: string }) {
  const href = `/projects/${slug}/t/${thread.id}`;
  const title = thread.is_legacy ? 'General discussion' : thread.title;
  const resolved = Boolean(thread.resolved_at);
  const unanswered = thread.reply_count === 0 && !resolved && !thread.is_legacy;
  const isDecision = !thread.is_legacy && /^decision\b/i.test(thread.title);
  const typeLabel = THREAD_TYPE_LABELS[thread.type] ?? 'Discussion';
  const people = thread.participants ?? [];
  const authorName = thread.is_legacy ? 'Earlier comments' : personName(thread.author);
  const accent = thread.pinned || isDecision;

  return (
    <li
      className={cn(
        'group relative transition-colors focus-within:bg-raised hover:bg-raised motion-reduce:transition-none',
        accent && 'bg-marker-soft/45',
        accent && "before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-marker before:content-['']"
      )}
    >
      <article className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-2 px-4 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-4 sm:px-5">
        <div className="pt-0.5">
          {resolved ? (
            <span
              title={thread.accepted_post_id ? 'Answered' : 'Resolved'}
              className="inline-flex size-9 items-center justify-center rounded-full bg-success-soft text-success ring-1 ring-success/25"
            >
              <CheckCircle2 aria-hidden className="size-5" />
              <span className="sr-only">{thread.accepted_post_id ? 'Answered' : 'Resolved'}</span>
            </span>
          ) : (
            <LensGlyph slug={thread.opLens ?? 'general'} size={36} />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold text-ink-2">{typeLabel}</span>
            {thread.opLens && (
              <span className="text-ink-3">
                <span aria-hidden>·</span> {getDiscipline(thread.opLens).short} lens
              </span>
            )}
            {thread.pinned && (
              <span className={cn(chip, 'bg-marker text-marker-foreground')}>
                <Pin aria-hidden /> Pinned
              </span>
            )}
            {isDecision && (
              <span className={cn(chip, 'bg-primary text-primary-foreground')}>
                <Gavel aria-hidden /> Decision
              </span>
            )}
            {resolved && thread.accepted_post_id && (
              <span className={cn(chip, 'bg-success-soft text-success ring-1 ring-success/25')}>Answered</span>
            )}
            {resolved && !thread.accepted_post_id && (
              <span className={cn(chip, 'bg-success-soft text-success ring-1 ring-success/25')}>Resolved</span>
            )}
            {unanswered && (
              <span className={cn(chip, 'bg-warning-soft text-warning ring-1 ring-warning/30')}>Unanswered</span>
            )}
            {thread.locked && (
              <span className="inline-flex items-center gap-1 text-ink-3">
                <Lock aria-hidden className="size-3" /> Locked
              </span>
            )}
          </div>

          <h3 className="mt-1 font-display text-[1.125rem] font-semibold leading-snug tracking-[-0.01em]">
            <Link
              href={href}
              className="rounded-sm after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring group-hover:text-primary"
            >
              {title}
            </Link>
          </h3>

          {thread.preview && <p className="mt-1 line-clamp-2 max-w-[68ch] text-sm leading-relaxed text-ink-2">{thread.preview}</p>}

          <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-2">
            {!thread.is_legacy && <Avatar seed={thread.author?.id ?? authorName} name={authorName} src={thread.author?.avatar_url} size={20} />}
            <span className="font-medium text-foreground/85">{authorName}</span>
            <span aria-hidden className="text-ink-3">·</span>
            <time dateTime={thread.last_post_at} title={new Date(thread.last_post_at).toLocaleString('en')}>
              active {relativeTime(thread.last_post_at)}
            </time>
          </p>
        </div>

        <div className="col-start-2 flex items-center gap-4 sm:col-start-3 sm:row-start-1 sm:flex-col sm:items-end sm:gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <MessageSquare aria-hidden className="size-4" />
            <span className="font-display text-lg font-semibold leading-none text-foreground t-num">{thread.reply_count}</span>
            <span className="sr-only">{thread.reply_count === 1 ? 'reply' : 'replies'}</span>
          </span>
          {thread.lenses.length > 0 && (
            <span className={cn('inline-flex items-center', people.length > 0 && 'sm:hidden')}>
              <LensDots slugs={thread.lenses} max={4} size={22} />
            </span>
          )}
          {people.length > 0 && (
            <span className="max-sm:hidden">
              <AvatarStack size={22} max={3} people={people.map((p) => ({ seed: p.id, name: p.name, src: p.avatar_url }))} />
            </span>
          )}
        </div>
      </article>
    </li>
  );
}
