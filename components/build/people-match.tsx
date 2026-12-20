'use client';

import { useState, useTransition } from 'react';
import { Search, Send } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { Avatar, PersonLink } from '@/components/build/person';
import { FormMessage, btnOutline, fieldCls } from '@/components/build/ui';
import { findPeopleForNeed, inviteToNeed, type MatchedPerson } from '@/lib/actions/needs';

type NeedOption = { id: string; title: string };

/** Managers: "People this idea needs". Loaded on demand because the ranking is rate limited. */
export default function PeopleMatch({ needs, projectId }: { needs: NeedOption[]; projectId: string }) {
  const [needId, setNeedId] = useState(needs[0]?.id ?? '');
  const [people, setPeople] = useState<MatchedPerson[] | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();

  if (needs.length === 0) return null;

  return (
    <section aria-labelledby="people-h" className="rounded-2xl border border-border/70 p-4 sm:p-5">
      <h3 id="people-h" className="font-semibold">
        People this idea needs
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Members whose skills and time fit an open need. Invites send a quiet notification, five a day at most.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="match-need">
          Need to match
        </label>
        <select id="match-need" value={needId} onChange={(e) => { setNeedId(e.target.value); setPeople(null); }} className={`${fieldCls} min-w-0 flex-1`}>
          {needs.map((n) => (
            <option key={n.id} value={n.id}>
              {n.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          className={btnOutline}
          onClick={() =>
            start(async () => {
              const r = await findPeopleForNeed(needId);
              setError(r.error);
              setPeople(r.people ?? null);
            })
          }
        >
          <Search aria-hidden className="size-4" />
          {pending ? 'Looking…' : 'Find people'}
        </button>
      </div>
      <FormMessage error={error} />
      {people && (
        <ul className="mt-3 divide-y divide-border/60" aria-live="polite">
          {people.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">No one matches yet. Share the idea with someone who has this skill.</li>
          )}
          {people.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar person={p} size={32} />
              <div className="min-w-0 flex-1 text-sm">
                <PersonLink person={p} />
                <p className="text-xs text-muted-foreground">
                  {p.matchedSkills.length > 0
                    ? `Lists ${p.matchedSkills.slice(0, 3).join(', ')}`
                    : p.discipline
                      ? 'Works in this lens'
                      : 'Related skills'}
                  {' · '}
                  {p.availability === 'open' ? 'Open' : 'Limited'}
                  {p.hoursPerWeek ? `, ${p.hoursPerWeek} hrs a week` : ''}
                </p>
              </div>
              <ActionButton run={() => inviteToNeed(needId, p.id, projectId)} className={btnOutline}>
                <Send aria-hidden className="size-4" />
                Invite
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
