'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { Avatar, PersonLink } from '@/components/build/person';
import { btnOutline, btnPrimary } from '@/components/build/ui';
import { respondToOffer } from '@/lib/actions/needs';
import { WINDOWS } from '@/lib/build/needs';
import { relativeTime } from '@/components/project/time';
import type { OfferView } from '@/lib/build/types';

/** Manager view of the offers on one need. */
export default function OffersPanel({ offers, projectId }: { offers: OfferView[]; projectId: string }) {
  const pending = offers.filter((o) => o.status === 'pending');
  const [open, setOpen] = useState(pending.length > 0);
  if (offers.length === 0) return null;
  return (
    <div className="mt-4 rounded-xl border border-border/70 bg-muted/30">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span>
          {pending.length > 0
            ? `${pending.length} ${pending.length === 1 ? 'person' : 'people'} offered to help`
            : 'Past offers'}
        </span>
        <span aria-hidden className="text-muted-foreground">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <ul className="divide-y divide-border/60 border-t border-border/60">
          {offers.map((o) => (
            <li key={o.id} className="flex flex-col gap-2 p-3 text-sm">
              <div className="flex items-center gap-2">
                <Avatar person={o.user} />
                <PersonLink person={o.user} />
                <span className="text-xs text-muted-foreground">{relativeTime(o.created_at)}</span>
                {o.status !== 'pending' && (
                  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{o.status}</span>
                )}
              </div>
              <p className="whitespace-pre-line break-words text-muted-foreground">{o.note}</p>
              <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {o.hours && <span>{o.hours} hrs a week</span>}
                {o.window && <span>{WINDOWS[o.window].label}</span>}
                {o.gentle && <span className="font-medium text-foreground">New here, go gentle</span>}
              </p>
              {o.status === 'pending' && (
                <div className="flex flex-wrap gap-2">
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
