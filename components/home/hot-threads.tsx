import Link from 'next/link';
import { Flame, MessageSquare } from 'lucide-react';
import { relativeTime } from '@/components/project/time';
import type { HotThread } from '@/lib/home/data';

const TYPE_LABEL: Record<string, string> = {
  discussion: 'Discussion', question: 'Question', critique_request: 'Critique', expert_wanted: 'Expert wanted',
  resource: 'Resource', update: 'Update', retro: 'Retro',
};

export default function HotThreads({ threads }: { threads: HotThread[] }) {
  if (threads.length === 0) {
    return <p className="rounded-2xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">Nothing is heating up yet. Start the first thread on an idea.</p>;
  }
  return (
    <ol className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-card/50">
      {threads.map((t) => (
        <li key={t.thread_id}>
          <Link
            href={`/projects/${encodeURIComponent(t.project_slug)}/t/${t.thread_id}`}
            className="flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Flame aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-orange-500" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.title}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                <span>{TYPE_LABEL[t.type] ?? t.type}</span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare aria-hidden="true" className="size-3" />
                  {t.reply_count} {t.reply_count === 1 ? 'reply' : 'replies'}
                </span>
                <time dateTime={t.last_post_at}>{relativeTime(t.last_post_at)}</time>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
