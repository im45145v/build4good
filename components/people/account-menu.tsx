'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import Avatar from './avatar';

/** <details> based menu that closes on outside click, Escape and navigation. Items are server-rendered children. */
export default function AccountMenu({
  label,
  avatarUrl,
  children,
}: {
  label: string;
  avatarUrl?: string | null;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    ref.current?.removeAttribute('open');
  }, [pathname]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.removeAttribute('open');
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && ref.current?.open) {
        ref.current.removeAttribute('open');
        ref.current.querySelector('summary')?.focus();
      }
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <details ref={ref} className="group/menu relative">
      <summary
        className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-border/70 py-1 pl-1 pr-2 text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
        aria-label={`Account menu for ${label}`}
      >
        <Avatar name={label} src={avatarUrl} size={24} />
        <span className="hidden max-w-[9rem] truncate lg:block">{label}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground transition-transform group-open/menu:rotate-180" />
      </summary>
      <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border/70 bg-popover p-1 shadow-lg">{children}</div>
    </details>
  );
}
