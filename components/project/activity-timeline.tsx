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
    <section aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="t-h2">
        Activity
      </h2>
      <ol className="relative mt-5 space-y-5 border-l-2 border-dashed border-input pl-7">
        {entries.map((entry) => {
          const { who, text, system } = describeActivity(entry, userNames);
          const autoPromoted = entry.action === 'auto_promoted';
          return (
            <li key={entry.id} className="relative">
              <span
                aria-hidden
                className={cn(
                  'absolute -left-[38px] top-0 flex size-5 items-center justify-center rounded-full border-2 bg-background',
                  system ? 'border-marker bg-marker-soft text-marker-soft-foreground' : 'border-primary/50'
                )}
              >
                {system ? (
                  <Bot className="size-2.5" />
                ) : (
                  <span className="size-1.5 rounded-full bg-primary" />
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
                    <span className="text-ink-2">{text}</span>
                  </>
                )}
              </p>
              <time
                dateTime={entry.created_at}
                title={new Date(entry.created_at).toUTCString()}
                className="t-caption"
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
