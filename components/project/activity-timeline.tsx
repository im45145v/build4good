import { Bot } from 'lucide-react';
import { cn } from 'cn';
import { relativeTime } from '@/components/project/time';
import {
  describeActivity,
  type ActivityEntry,
} from '@/components/project/activity-describe';

export default function ActivityTimeline({
  entries,
  userNames,
}: {
  entries: ActivityEntry[];
  userNames: Record<string, string>;
}) {
  if (entries.length === 0) return null;

  return (
    <section aria-labelledby="activity-heading" className="mt-12">
      <h2 id="activity-heading" className="font-heading text-xl font-semibold">
        Activity
      </h2>
      <ol className="relative mt-5 space-y-5 border-l border-border/70 pl-6">
        {entries.map((entry) => {
          const { who, text, system } = describeActivity(entry, userNames);
          const autoPromoted = entry.action === 'auto_promoted';
          return (
            <li key={entry.id} className="relative">
              <span
                aria-hidden
                className={cn(
                  'absolute -left-[31px] top-0.5 flex size-4 items-center justify-center rounded-full border bg-background',
                  system ? 'border-primary/60 text-primary' : 'border-border'
                )}
              >
                {system ? (
                  <Bot className="size-2.5" />
                ) : (
                  <span className="size-1.5 rounded-full bg-muted-foreground" />
                )}
              </span>
              <p className="text-sm leading-snug">
                {autoPromoted ? (
                  <>
                    <span className="font-medium">{who}</span>: {text}
                  </>
                ) : (
                  <>
                    <span className="font-medium">{who}</span>{' '}
                    <span className="text-muted-foreground">{text}</span>
                  </>
                )}
              </p>
              <time
                dateTime={entry.created_at}
                title={new Date(entry.created_at).toUTCString()}
                className="text-xs text-muted-foreground"
              >
                {relativeTime(entry.created_at)}
              </time>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
