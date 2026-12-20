import Link from 'next/link';
import { Flame, MessageSquare } from 'lucide-react';
import { relativeTime } from '@/components/project/time';
import { EmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';
import type { HotThread } from '@/lib/home/data';

const TYPE_LABEL: Record<string, string> = {
  discussion: 'Discussion', question: 'Question', critique_request: 'Critique', expert_wanted: 'Expert wanted',
  resource: 'Resource', update: 'Update', retro: 'Retro',
};

/** Conversation list: flame rank, title, where it lives, and a reply count that reads as a number. */
export default function HotThreads({ threads }: { threads: HotThread[] }) {
  if (threads.length === 0) {
    return (
      <EmptyState
        compact
        art="threads"
        title="Nothing is heating up yet"
        description="Start the first thread on an idea and it will show up here."
        action={<Link href="/?view=all" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Browse ideas</Link>}
      />
    );
  }
  return (
    <ol className="rounded-xl border border-border bg-card">
      {threads.map((t, i) => (
        <li key={t.thread_id} className="border-b border-dashed border-input last:border-b-0">
          <Link
            href={`/projects/${encodeURIComponent(t.project_slug)}/t/${t.thread_id}`}
            className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <span
              aria-hidden
              className={`flex size-8 shrink-0 items-center justify-center rounded-full ${i === 0 ? 'bg-marker text-marker-foreground' : 'bg-sunken text-ink-2'}`}
            >
              <Flame className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="t-h4 block truncate group-hover:text-primary">{t.title}</span>
              <span className="t-caption mt-0.5 flex flex-wrap items-center gap-x-2">
                <span className="font-medium text-ink-2">{TYPE_LABEL[t.type] ?? t.type}</span>
                <span aria-hidden>·</span>
                <span className="truncate capitalize">{t.project_slug.replace(/-/g, ' ')}</span>
                <span aria-hidden>·</span>
                <time dateTime={t.last_post_at}>{relativeTime(t.last_post_at)}</time>
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-center leading-none text-ink-2">
              <span className="inline-flex items-center gap-1 font-display text-xl font-semibold text-foreground t-num">
                <MessageSquare aria-hidden className="size-3.5 text-ink-3" />
                {t.reply_count}
              </span>
              <span className="mt-1 text-[0.6875rem]">{t.reply_count === 1 ? 'reply' : 'replies'}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
