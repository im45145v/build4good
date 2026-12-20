'use client';

import { useState } from 'react';
import { Check, ChevronDown, Clock, HeartHandshake, X } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { Avatar, PersonLink } from '@/components/build/person';
import { btnOutline, btnPrimary } from '@/components/build/ui';
import { respondToOffer } from '@/lib/actions/needs';
import { WINDOWS } from '@/lib/build/needs';
import { relativeTime } from '@/components/project/time';
import type { OfferView } from '@/lib/build/types';
import { cn } from 'cn';

const STATUS_CLS: Record<string, string> = {
  accepted: 'border-success/30 bg-success-soft text-success',
  declined: 'border-border bg-sunken text-ink-2',
  withdrawn: 'border-border bg-sunken text-ink-2',
};

/** Manager view of the offers on one need: a tab hanging off the ticket. */
export default function OffersPanel({ offers, projectId }: { offers: OfferView[]; projectId: string }) {
  const pending = offers.filter((o) => o.status === 'pending');
  const [open, setOpen] = useState(pending.length > 0);
  if (offers.length === 0) return null;
  return (
    <div className="mx-3 rounded-b-xl border border-t-0 border-border bg-sunken/70 sm:mx-6">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
      >
        <span className="flex items-center gap-2">
          <HeartHandshake aria-hidden className="size-4 text-primary" />
          {pending.length > 0 ? `${pending.length} ${pending.length === 1 ? 'person' : 'people'} offered to help` : 'Past offers'}
        </span>
        <ChevronDown aria-hidden className={cn('size-4 text-ink-3 transition-transform', open && 'rotate-180')} />
        <span className="sr-only">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <ul className="divide-y divide-dashed divide-input border-t border-dashed border-input">
          {offers.map((o) => (
            <li key={o.id} className="grid gap-2 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <Avatar person={o.user} size={32} />
                <div className="min-w-0 leading-tight">
                  <PersonLink person={o.user} />
                  <p className="t-caption">{relativeTime(o.created_at)}</p>
                </div>
                {o.status !== 'pending' && (
                  <span className={cn('ml-auto rounded-full border px-2 py-0.5 text-xs font-semibold capitalize', STATUS_CLS[o.status])}>{o.status}</span>
                )}
              </div>
              {o.note && <p className="whitespace-pre-line break-words rounded-lg bg-card px-3 py-2 text-ink-2 ring-1 ring-border">{o.note}</p>}
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                {o.hours && (
                  <span className="inline-flex items-center gap-1">
                    <Clock aria-hidden className="size-3.5" />
                    <span className="t-num">{o.hours}</span> hrs a week
                  </span>
                )}
                {o.window && <span>{WINDOWS[o.window].label}</span>}
                {o.gentle && <span className="rounded-full bg-marker-soft px-2 py-0.5 font-semibold text-foreground">New here, go gentle</span>}
              </p>
              {o.status === 'pending' && (
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <ActionButton run={() => respondToOffer(o.id, true, projectId)} className={btnPrimary}>
                    <Check aria-hidden className="size-4" />
                    Accept
                  </ActionButton>
                  <ActionButton run={() => respondToOffer(o.id, false, projectId)} className={btnOutline}>
                    <X aria-hidden className="size-4" />
                    Decline
                  </ActionButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
