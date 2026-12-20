'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { BookOpen, Bot, HandHeart, Hammer, MessagesSquare, Newspaper, Users } from 'lucide-react';
import { cn } from 'cn';

import { TAB_IDS, type TabId } from '@/lib/forum/tabs';

export { TAB_IDS };
export type { TabId };

const LABELS: Record<TabId, string> = {
  discussion: 'Discussion',
  needs: 'Needs',
  team: 'Team',
  build: 'Build',
  updates: 'Updates',
  ai: 'AI',
  about: 'About',
};

/**
 * Server-navigated tabs (?tab=). Roving tabindex + Arrow/Home/End move focus
 * (manual activation: Enter or click follows the link), per the WAI-ARIA tabs pattern.
 */
const ICONS: Record<TabId, typeof BookOpen> = {
  discussion: MessagesSquare,
  needs: HandHeart,
  team: Users,
  build: Hammer,
  updates: Newspaper,
  ai: Bot,
  about: BookOpen,
};

export default function ProjectTabs({
  slug,
  active,
  counts,
}: {
  slug: string;
  active: TabId;
  counts: Partial<Record<TabId, number>>;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const tabs = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>('[role="tab"]') ?? []);
    const i = tabs.findIndex((t) => t === document.activeElement);
    if (i < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      tabs[next].focus();
      tabs[next].scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  return (
    <div className="sticky top-[65px] z-20 -mx-4 border-b border-border bg-background/90 px-4 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Idea sections"
        onKeyDown={onKeyDown}
        className="-mb-px flex snap-x gap-0.5 overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto"
      >
        {TAB_IDS.map((id) => {
          const selected = id === active;
          const n = counts[id];
          const Icon = ICONS[id];
          return (
            <Link
              key={id}
              id={`tab-${id}`}
              href={id === 'discussion' ? `/projects/${slug}` : `/projects/${slug}?tab=${id}`}
              role="tab"
              scroll={false}
              aria-selected={selected}
              aria-controls={`panel-${id}`}
              tabIndex={selected ? 0 : -1}
              className={cn(
                'relative inline-flex min-h-12 shrink-0 snap-start items-center gap-1.5 px-3.5 text-sm font-medium outline-none transition-colors focus-visible:bg-primary-soft motion-reduce:transition-none [&_svg]:size-4',
                selected
                  ? 'text-foreground after:absolute after:inset-x-2.5 after:bottom-0 after:h-[3px] after:rounded-full after:bg-primary'
                  : 'text-ink-2 hover:text-foreground'
              )}
            >
              <Icon aria-hidden className={cn(selected ? 'text-primary' : 'text-ink-3')} />
              {LABELS[id]}
              {typeof n === 'number' && n > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs font-semibold leading-5 t-num',
                    selected ? 'bg-primary-soft text-primary-soft-foreground' : 'bg-sunken text-ink-2'
                  )}
                >
                  {n}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
