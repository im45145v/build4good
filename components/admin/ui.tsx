import * as React from 'react';
import {
  Flag, Lightbulb, Megaphone, MessageSquare, MessagesSquare, HandHelping, Reply, ShieldCheck, Shield, User, Sprout, Star, Leaf, type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { Alert } from '@/components/ui/alert';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';

/* Class strings kept as the shared vocabulary for admin forms (native <button>/<Link>, server-friendly). */
export const btn =
  'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4';
export const btnPrimary = `${btn} bg-primary text-primary-foreground hover:bg-primary/90`;
export const btnDanger = `${btn} border border-destructive/30 bg-danger-soft text-destructive hover:bg-destructive/15`;
export const btnGhost = `${btn} border border-input bg-card text-foreground hover:bg-sunken`;
export const fieldCls =
  'h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-ring/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35';

export function PageHead({
  title,
  count,
  children,
  actions,
}: {
  title: string;
  count?: number;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="grid max-w-[62ch] gap-1">
        <h1 className="t-h2 flex items-baseline gap-2.5">
          {title}
          {count != null && <span className="t-num t-h4 text-ink-3">{count}</span>}
        </h1>
        {children && <p className="t-small text-ink-2">{children}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Flash({ done, error }: { done?: string; error?: string }) {
  if (error) {
    const text =
      error === 'forbidden'
        ? 'You do not have permission for that action.'
        : error === 'invalid'
          ? 'Some of that input is missing or not valid. Check it and try again.'
          : 'That did not go through. Nothing was changed. Try again.';
    return <Alert kind="danger" title="Not done" className="mb-5">{text}</Alert>;
  }
  if (done) return <Alert kind="success" title="Done" className="mb-5">The change is in effect and recorded in the log.</Alert>;
  return null;
}

/** Calm empty state: tell the moderator what this queue is for and that being empty is good. */
export function Empty({
  children,
  title = 'All quiet',
  art = 'threads',
}: {
  children: React.ReactNode;
  title?: string;
  art?: 'threads' | 'needs' | 'people' | 'no-results';
}) {
  return <EmptyState compact art={art} title={title} description={children} />;
}

/** Bordered panel whose rows are separated by hairlines. Use with <Row>. */
export function Rows({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <ul className={cn('divide-y divide-border overflow-hidden rounded-xl border border-border bg-card', className)}>
      {children}
    </ul>
  );
}

export function Row({ children, className }: { children: React.ReactNode; className?: string }) {
  return <li className={cn('px-4 py-4 sm:px-5', className)}>{children}</li>;
}

/** A standalone card in a vertical list (reports, credentials) where each item needs its own space. */
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <li className={cn('rounded-xl border border-border bg-card p-4 sm:p-5', className)}>{children}</li>;
}

export function ListHeading({ children, count, id }: { children: React.ReactNode; count?: number; id?: string }) {
  return (
    <h2 id={id} className="t-h4 mb-3 flex items-baseline gap-2">
      {children}
      {count != null && <span className="t-num t-small font-normal text-ink-3">{count}</span>}
    </h2>
  );
}

const TYPE_ICON: Record<string, [LucideIcon, string]> = {
  project: [Lightbulb, 'Idea'],
  comment: [MessageSquare, 'Comment'],
  thread: [MessagesSquare, 'Thread'],
  post: [Reply, 'Reply'],
  need: [HandHelping, 'Need'],
  update: [Megaphone, 'Update'],
  user: [User, 'Member'],
  task: [Flag, 'Task'],
};

/** What kind of thing was reported or hidden: icon plus text, never colour alone. */
export function TypePill({ type, className }: { type: string; className?: string }) {
  const [Icon, label] = TYPE_ICON[type] ?? [Flag, type];
  return (
    <Chip tone="neutral" icon={<Icon aria-hidden />} className={className}>
      {label}
    </Chip>
  );
}

export function RoleBadge({ admin, moderator }: { admin?: boolean | null; moderator?: boolean | null }) {
  if (admin) return <Chip tone="primary" icon={<ShieldCheck aria-hidden />}>Admin</Chip>;
  if (moderator) return <Chip tone="marker" icon={<Shield aria-hidden />}>Moderator</Chip>;
  return null;
}

const TRUST_ICONS: LucideIcon[] = [Sprout, Leaf, Star, ShieldCheck];
export function TrustBadge({ level, label }: { level: number; label: string }) {
  const Icon = TRUST_ICONS[Math.min(Math.max(level, 0), 3)];
  return <Chip tone="neutral" icon={<Icon aria-hidden />}>{label}</Chip>;
}

export function When({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={new Date(iso).toISOString()} className="t-num">
      {new Date(iso).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC
    </time>
  );
}
