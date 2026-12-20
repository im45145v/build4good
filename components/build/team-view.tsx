import Link from 'next/link';
import { Crown, Info, UserPlus } from 'lucide-react';
import LensChip from '@/components/build/lens-chip';
import { Avatar, PersonLink } from '@/components/build/person';
import { RemoveMemberButton, StepBackButton } from '@/components/build/member-actions';
import ClaimDialog from '@/components/build/claim-dialog';
import PeopleMatch from '@/components/build/people-match';
import CreditForm from '@/components/build/credit-form';
import GrantEditor from '@/components/project/grant-editor';
import { EmptyBlock, SectionTitle } from '@/components/build/ui';
import { CORE_TEAM_CAP, groupByLens, splitCore } from '@/lib/build/team';
import { needSize, SIZE_META } from '@/lib/build/needs';
import { personName, type NeedView, type PersonView } from '@/lib/build/types';
import { getDiscipline } from '@/lib/disciplines';

export type TeamMemberView = {
  person: PersonView;
  roleLabel: string;
  disciplineSlug: string | null;
  joinedAt: string;
  isProposer: boolean;
  contributions: number;
};

export default function TeamView({
  projectId,
  projectSlug,
  userId,
  canManage,
  members,
  openNeeds,
}: {
  projectId: string;
  projectSlug: string;
  userId: string | null;
  canManage: boolean;
  members: TeamMemberView[];
  openNeeds: NeedView[];
}) {
  const flat = members.map((m) => ({ ...m, userId: m.person.id }));
  const { core, contributors } = splitCore(flat);
  const groups = groupByLens(core);
  const isMember = !!userId && members.some((m) => m.person.id === userId);
  const isProposer = !!userId && members.some((m) => m.person.id === userId && m.isProposer);
  const loginHref = `/login?next=${encodeURIComponent(`/projects/${projectSlug}?tab=team`)}`;

  const renderMember = (m: (typeof flat)[number]) => (
    <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
      <Avatar person={m.person} size={36} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex flex-wrap items-center gap-1.5 text-sm">
          <PersonLink person={m.person} />
          {m.isProposer && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Crown aria-hidden className="size-3" />
              Proposer
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {m.roleLabel}
          {m.contributions > 0 && ` · ${m.contributions} ${m.contributions === 1 ? 'contribution' : 'contributions'}`}
        </p>
      </div>
      {userId === m.userId && !m.isProposer && <StepBackButton projectId={projectId} />}
      {canManage && userId !== m.userId && !m.isProposer && (
        <RemoveMemberButton projectId={projectId} userId={m.userId} name={personName(m.person)} />
      )}
    </li>
  );

  return (
    <div className="space-y-8">
      <section aria-labelledby="team-h" className="space-y-4">
        <SectionTitle count={members.length}>
          <span id="team-h">Team</span>
        </SectionTitle>

        {members.length === 0 ? (
          <EmptyBlock icon={<UserPlus className="size-5" />} title="No team yet.">
            Open a need and the right people can raise their hand.
          </EmptyBlock>
        ) : (
          <>
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.slug}>
                  <h3 className="flex items-center gap-2 text-sm font-medium">
                    <LensChip slug={g.slug} label={getDiscipline(g.slug).label} />
                  </h3>
                  <ul className="mt-1 divide-y divide-border/60">{g.members.map(renderMember)}</ul>
                </div>
              ))}
            </div>
            {contributors.length > 0 && (
              <div>
                <h3 className="text-sm font-medium">Contributors</h3>
                <ul className="mt-1 divide-y divide-border/60">{contributors.map(renderMember)}</ul>
              </div>
            )}
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Teams stay small on purpose: up to {CORE_TEAM_CAP} core members, then contributors.
                {members.length > CORE_TEAM_CAP
                  ? ` This idea has ${members.length - CORE_TEAM_CAP} ${members.length - CORE_TEAM_CAP === 1 ? 'contributor' : 'contributors'} beyond the core.`
                  : ` ${CORE_TEAM_CAP - members.length > 0 ? `${CORE_TEAM_CAP - members.length} core ${CORE_TEAM_CAP - members.length === 1 ? 'place is' : 'places are'} still free.` : 'The core team is full.'}`}
                {isMember && !isProposer ? ' You can step back any time, no questions.' : ''}
              </span>
            </p>
          </>
        )}
        {canManage && <GrantEditor projectId={projectId} />}
      </section>

      <section aria-labelledby="roles-h" className="space-y-3">
        <SectionTitle count={openNeeds.length}>
          <span id="roles-h">Open roles</span>
        </SectionTitle>
        {openNeeds.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No open roles.{' '}
            {canManage ? (
              <Link href={`/projects/${projectSlug}?tab=needs`} className="text-primary hover:underline">
                Add a need
              </Link>
            ) : (
              'Check the Needs tab for small ways to help.'
            )}
          </p>
        ) : (
          <ul className="space-y-2">
            {openNeeds.map((n) => {
              const size = needSize(n);
              return (
                <li key={n.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 p-3">
                  <LensChip slug={n.disciplineSlug} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{n.title}</p>
                    {size && <p className="text-xs text-muted-foreground">{SIZE_META[size].estimate}</p>}
                  </div>
                  <ClaimDialog need={n} projectId={projectId} userId={userId} isMember={isMember} loginHref={loginHref} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canManage && (
        <>
          <PeopleMatch needs={openNeeds.map((n) => ({ id: n.id, title: n.title }))} projectId={projectId} />
          <CreditForm
            projectId={projectId}
            members={members.filter((m) => m.person.id !== userId).map((m) => ({ id: m.person.id, name: personName(m.person) }))}
          />
        </>
      )}
    </div>
  );
}
