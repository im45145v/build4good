'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { cn } from 'cn';

export const TAB_IDS = ['discussion', 'needs', 'team', 'build', 'updates', 'ai', 'about'] as const;
export type TabId = (typeof TAB_IDS)[number];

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
    <div className="relative border-b border-border/70">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Idea sections"
        onKeyDown={onKeyDown}
        className="-mb-px flex snap-x gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto"
      >
        {TAB_IDS.map((id) => {
          const selected = id === active;
          const n = counts[id];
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
                'inline-flex min-h-11 shrink-0 snap-start items-center gap-1.5 border-b-2 px-3 text-sm font-medium transition-colors motion-reduce:transition-none',
                selected
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
              )}
            >
              {LABELS[id]}
              {typeof n === 'number' && n > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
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
