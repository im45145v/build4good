'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, BellRing, Bookmark, BookmarkCheck } from 'lucide-react';
import { cn } from 'cn';
import {
  toggleBookmark,
  toggleFollowProject,
  toggleFollowThread,
  type ToggleResult,
} from '@/lib/actions/forum';

type Kind = 'follow-thread' | 'follow-project' | 'bookmark-thread' | 'bookmark-project';

const CONFIG: Record<
  Kind,
  { off: string; on: string; Off: typeof Bell; On: typeof Bell; announceOn: string; announceOff: string }
> = {
  'follow-thread': {
    off: 'Follow thread', on: 'Following', Off: Bell, On: BellRing,
    announceOn: 'You are following this thread.', announceOff: 'You stopped following this thread.',
  },
  'follow-project': {
    off: 'Follow idea', on: 'Following', Off: Bell, On: BellRing,
    announceOn: 'You are following this idea.', announceOff: 'You stopped following this idea.',
  },
  'bookmark-thread': {
    off: 'Save', on: 'Saved', Off: Bookmark, On: BookmarkCheck,
    announceOn: 'Saved to your bookmarks.', announceOff: 'Removed from your bookmarks.',
  },
  'bookmark-project': {
    off: 'Save', on: 'Saved', Off: Bookmark, On: BookmarkCheck,
    announceOn: 'Saved to your bookmarks.', announceOff: 'Removed from your bookmarks.',
  },
};

/** One optimistic on/off button for follow + bookmark, with a polite live region. */
export default function ToggleButton({
  kind,
  id,
  initial,
  nextPath,
  signedIn,
  className,
}: {
  kind: Kind;
  id: string;
  initial: boolean;
  nextPath: string;
  signedIn: boolean;
  className?: string;
}) {
  const [on, setOn] = useState(initial);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const router = useRouter();
  const c = CONFIG[kind];
  const Icon = on ? c.On : c.Off;

  function click() {
    if (!signedIn) {
      router.push(`/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const prev = on;
    setOn(!prev);
    setMessage('');
    startTransition(async () => {
      try {
        let result: ToggleResult;
        if (kind === 'follow-thread') result = await toggleFollowThread(id);
        else if (kind === 'follow-project') result = await toggleFollowProject(id);
        else result = await toggleBookmark(kind === 'bookmark-thread' ? 'thread' : 'project', id);
        if ('error' in result) {
          setOn(prev);
          if (result.error === 'AUTH_REQUIRED') router.push(`/login?next=${encodeURIComponent(nextPath)}`);
          else setMessage(result.error);
          return;
        }
        setOn(result.on);
        setMessage(result.on ? c.announceOn : c.announceOff);
      } catch {
        setOn(prev);
        setMessage('That did not save. Try again?');
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={click}
        aria-pressed={on}
        aria-busy={pending}
        className={cn(
          'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-semibold shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
          on
            ? 'border-primary/30 bg-primary-soft text-primary-soft-foreground'
            : 'border-input bg-card text-foreground hover:border-ring/60 hover:bg-raised',
          className
        )}
      >
        <Icon className={cn('size-4', on && 'fill-current/15')} aria-hidden />
        {on ? c.on : c.off}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {message}
      </span>
    </>
  );
}
