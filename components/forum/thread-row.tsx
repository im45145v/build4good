import Link from 'next/link';
import { CheckCircle2, Lock, MessageSquare, Pin } from 'lucide-react';
import LensBadge, { LensDot } from '@/components/forum/lens-badge';
import { relativeTime } from '@/components/project/time';
import { THREAD_TYPE_LABELS } from '@/lib/forum/templates';
import { personName, type ThreadRow } from '@/lib/forum/types';

export type ThreadSummary = ThreadRow & {
  preview: string;
  opLens: string | null;
  lenses: string[]; // slugs of lenses that have posted in the thread
};

export default function ThreadRow({
  thread,
  slug,
}: {
  thread: ThreadSummary;
  slug: string;
}) {
  const href = `/projects/${slug}/t/${thread.id}`;
  const title = thread.is_legacy ? 'General discussion' : thread.title;
  const resolved = Boolean(thread.resolved_at);
  const unanswered = thread.reply_count === 0 && !resolved && !thread.is_legacy;
  const typeLabel = THREAD_TYPE_LABELS[thread.type] ?? 'Discussion';
  const others = thread.lenses.filter((l) => l !== thread.opLens);

  return (
    <li className="relative">
      <article className="group flex min-h-14 flex-col gap-1.5 rounded-xl border border-border/70 bg-card/50 px-4 py-3 transition-colors focus-within:border-primary/50 hover:border-primary/40 hover:bg-card motion-reduce:transition-none">
        <div className="flex flex-wrap items-center gap-1.5">
          {thread.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <Pin className="size-3" aria-hidden /> Pinned
            </span>
          )}
          <LensBadge slug={thread.opLens ?? 'general'} />
          <span className="text-xs text-muted-foreground">{typeLabel}</span>
          {resolved && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3" aria-hidden />
              {thread.accepted_post_id ? 'Answered' : 'Resolved'}
            </span>
          )}
          {unanswered && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
              Unanswered
            </span>
          )}
          {thread.locked && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="size-3" aria-hidden /> Locked
            </span>
          )}
        </div>

        <h3 className="text-base font-semibold leading-snug">
          <Link
            href={href}
            className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
          >
            {title}
          </Link>
        </h3>

        {thread.preview && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{thread.preview}</p>
        )}

        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            {thread.is_legacy ? 'Earlier comments' : personName(thread.author)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3" aria-hidden />
            {thread.reply_count} {thread.reply_count === 1 ? 'reply' : 'replies'}
          </span>
          {others.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="sr-only">Lenses that replied:</span>
              {others.slice(0, 5).map((l) => (
                <LensDot key={l} slug={l} />
              ))}
              {others.length > 5 && <span>+{others.length - 5}</span>}
            </span>
          )}
          <time dateTime={thread.last_post_at} title={new Date(thread.last_post_at).toLocaleString('en')}>
            Active {relativeTime(thread.last_post_at)}
          </time>
        </div>
      </article>
    </li>
  );
}
