'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { getUnreadCount } from '@/lib/actions/notifications';
import { badgeCount } from '@/lib/people/notifications';

const MIN_GAP_MS = 60_000;

/**
 * Bell with an unread badge. The count is rendered by the server; the client only refreshes it when the tab
 * regains focus (at most once a minute). No polling.
 */
export default function NotificationBell({ initial }: { initial: number }) {
  const [count, setCount] = useState(initial);
  const last = useRef(0);

  // server re-render with a fresh count (e.g. after marking read)
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setCount(initial);
  }

  useEffect(() => {
    last.current = Date.now();
    async function refresh() {
      if (document.visibilityState !== 'visible' || Date.now() - last.current < MIN_GAP_MS) return;
      last.current = Date.now();
      try {
        setCount(await getUnreadCount());
      } catch {
        /* keep the last known count */
      }
    }
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return (
    <Link
      href="/me/notifications"
      aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
      className="relative inline-flex size-8 items-center justify-center rounded-lg border border-border/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Bell aria-hidden="true" className="size-4" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1.5 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground"
        >
          {badgeCount(count)}
        </span>
      )}
    </Link>
  );
}
