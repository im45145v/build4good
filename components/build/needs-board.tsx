'use client';

import { useMemo, useState } from 'react';
import { HandHelping } from 'lucide-react';
import NeedCard from '@/components/build/need-card';
import ClaimDialog, { ReleaseButton } from '@/components/build/claim-dialog';
import NeedForm from '@/components/build/need-form';
import OffersPanel from '@/components/build/offers-panel';
import ActionButton from '@/components/build/action-button';
import { EmptyBlock, SectionTitle, btnGhost, btnOutline, fieldCls } from '@/components/build/ui';
import { setNeedStatus } from '@/lib/actions/needs';
import { DISCIPLINES } from '@/lib/disciplines';
import { NEED_SIZES, needSize } from '@/lib/build/needs';
import type { NeedView, SkillOption, ThreadOption } from '@/lib/build/types';

type StatusFilter = 'live' | 'open' | 'filled' | 'closed' | 'all';

export default function NeedsBoard({
  needs,
  projectId,
  projectSlug,
  userId,
  memberIds,
  canManage,
  skills,
  threads,
  canSuggest,
}: {
  needs: NeedView[];
  projectId: string;
  projectSlug: string;
  userId: string | null;
  memberIds: string[];
  canManage: boolean;
  skills: SkillOption[];
  threads: ThreadOption[];
  canSuggest?: boolean;
}) {
  const [lens, setLens] = useState('all');
  const [size, setSize] = useState('all');
  const [status, setStatus] = useState<StatusFilter>('live');

  const shown = useMemo(
    () =>
      needs.filter((n) => {
        if (lens !== 'all' && n.disciplineSlug !== lens) return false;
        if (size !== 'all' && needSize(n) !== size) return false;
        if (status === 'live') return n.status !== 'closed';
        return status === 'all' || n.status === status;
      }),
    [needs, lens, size, status]
  );
  const lensesPresent = DISCIPLINES.filter((d) => needs.some((n) => n.disciplineSlug === d.slug));
  const isMember = !!userId && memberIds.includes(userId);
  const loginHref = `/login?next=${encodeURIComponent(`/projects/${projectSlug}?tab=needs`)}`;

  return (
    <section aria-labelledby="needs-h" className="space-y-4">
      <div id="needs-h">
        <SectionTitle
          count={needs.filter((n) => n.status === 'open').length}
          action={canManage ? <NeedForm projectId={projectId} skills={skills} threads={threads} /> : undefined}
        >
          Open needs
        </SectionTitle>
      </div>

      {needs.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter needs">
          <label className="sr-only" htmlFor="f-lens">Lens</label>
          <select id="f-lens" value={lens} onChange={(e) => setLens(e.target.value)} className={`${fieldCls} !w-auto`}>
            <option value="all">All lenses</option>
            {lensesPresent.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.short}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="f-size">Size</label>
          <select id="f-size" value={size} onChange={(e) => setSize(e.target.value)} className={`${fieldCls} !w-auto`}>
            <option value="all">Any size</option>
            {NEED_SIZES.map((s) => (
              <option key={s} value={s}>
                Size {s}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="f-status">Status</label>
          <select id="f-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={`${fieldCls} !w-auto`}>
            <option value="live">Open and filled</option>
            <option value="open">Open only</option>
            <option value="filled">Filled</option>
            <option value="closed">Closed</option>
            <option value="all">Everything</option>
          </select>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {shown.length} {shown.length === 1 ? 'need' : 'needs'} shown
      </p>

      {shown.length === 0 ? (
        <EmptyBlock icon={<HandHelping className="size-5" />} title={needs.length === 0 ? 'No open needs right now.' : 'No needs match those filters.'}>
          {needs.length === 0
            ? canManage
              ? 'Want to ask for something specific? Add a need and the right people will see it.'
              : canSuggest
                ? 'Have a thought on what this idea needs? Start a thread in Discussion and suggest one.'
                : 'Check back soon, or start a thread in Discussion to suggest one.'
            : 'Try another lens or size.'}
        </EmptyBlock>
      ) : (
        <ul className="space-y-3">
          {shown.map((n) => (
            <li key={n.id}>
              <NeedCard need={n} projectSlug={projectSlug}>
                <ClaimDialog need={n} projectId={projectId} userId={userId} isMember={isMember} loginHref={loginHref} />
                {userId && n.myOffer?.status === 'accepted' && <ReleaseButton projectId={projectId} userId={userId} />}
                {canManage && n.status !== 'closed' && (
                  <>
                    <NeedForm projectId={projectId} skills={skills} threads={threads} need={n} />
                    <ActionButton
                      run={() => setNeedStatus(n.id, 'closed')}
                      confirm={`Close "${n.title}"? People will no longer see it as open.`}
                      className={btnGhost}
                    >
                      Close
                    </ActionButton>
                  </>
                )}
                {canManage && n.status === 'closed' && (
                  <ActionButton run={() => setNeedStatus(n.id, 'open')} className={btnOutline}>
                    Reopen
                  </ActionButton>
                )}
              </NeedCard>
              {canManage && <OffersPanel offers={n.offers} projectId={projectId} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
