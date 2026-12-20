import Link from 'next/link';
import { Crown, Sparkles } from 'lucide-react';
import { LensGlyph } from '@/components/brand/lens-motifs';
import { LensIcon, lensStyle } from '@/components/brand/lens-icons';
import { Alert } from '@/components/ui/alert';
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
    <li key={m.userId} className="flex items-center gap-3 rounded-lg bg-card p-3 ring-1 ring-border">
      <Avatar person={m.person} size={44} lens={m.disciplineSlug} />
      <div className="min-w-0 flex-1 leading-snug">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <PersonLink person={m.person} />
          {m.isProposer && (
            <span className="inline-flex items-center gap-1 rounded-full bg-marker-soft px-1.5 py-0.5 text-[0.7rem] font-semibold text-foreground">
              <Crown aria-hidden className="size-3" />
              Proposer
            </span>
          )}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-2">
          <span className="rounded-full border border-input bg-sunken px-2 py-px font-medium">{m.roleLabel}</span>
          {m.contributions > 0 && (
            <span className="inline-flex items-center gap-1">
              <Sparkles aria-hidden className="size-3 text-marker-foreground" />
              <span className="t-num">{m.contributions}</span> {m.contributions === 1 ? 'contribution' : 'contributions'}
            </span>
          )}
        </p>
      </div>
      {userId === m.userId && !m.isProposer && <StepBackButton projectId={projectId} />}
      {canManage && userId !== m.userId && !m.isProposer && (
        <RemoveMemberButton projectId={projectId} userId={m.userId} name={personName(m.person)} />
      )}
    </li>
  );

  return (
    <div className="space-y-10">
      <section aria-labelledby="team-h" className="space-y-5">
        <SectionTitle count={members.length} hint="People are grouped by the lens they bring. Every angle counts.">
          <span id="team-h">Team</span>
        </SectionTitle>

        {members.length === 0 ? (
          <EmptyBlock art="people" title="No team yet.">
            Open a need and the right people can raise their hand.
          </EmptyBlock>
        ) : (
          <>
            <div className="grid items-start gap-4 md:grid-cols-2">
              {groups.map((g) => (
                <div key={g.slug} style={lensStyle(g.slug)} className="overflow-hidden rounded-xl border border-border bg-sunken/70">
                  <div className="flex items-center gap-2.5 border-b border-dashed border-input bg-[hsl(var(--lens-h)_70%_96%)] px-4 py-2.5 dark:bg-[hsl(var(--lens-h)_30%_14%)]">
                    <LensGlyph slug={g.slug} size={28} />
                    <h3 className="t-h4 flex-1">{getDiscipline(g.slug).label}</h3>
                    <span className="t-num text-xs text-ink-2">{g.members.length}</span>
                  </div>
                  <ul className="grid gap-2.5 p-3">{g.members.map(renderMember)}</ul>
                </div>
              ))}
            </div>
            {contributors.length > 0 && (
              <div className="grid gap-2">
                <h3 className="t-h4">Contributors</h3>
                <ul className="grid gap-2.5 sm:grid-cols-2">{contributors.map(renderMember)}</ul>
              </div>
            )}
            <Alert kind="info" className="py-2.5">
              Teams stay small on purpose: up to {CORE_TEAM_CAP} core members, then contributors.
              {members.length > CORE_TEAM_CAP
                ? ` This idea has ${members.length - CORE_TEAM_CAP} ${members.length - CORE_TEAM_CAP === 1 ? 'contributor' : 'contributors'} beyond the core.`
                : ` ${CORE_TEAM_CAP - members.length > 0 ? `${CORE_TEAM_CAP - members.length} core ${CORE_TEAM_CAP - members.length === 1 ? 'place is' : 'places are'} still free.` : 'The core team is full.'}`}
              {isMember && !isProposer ? ' You can step back any time, no questions.' : ''}
            </Alert>
          </>
        )}
        {canManage && <GrantEditor projectId={projectId} />}
      </section>

      <section aria-labelledby="roles-h" className="space-y-4">
        <SectionTitle count={openNeeds.length} hint="Empty chairs at the table. Take one if it fits.">
          <span id="roles-h">Open roles</span>
        </SectionTitle>
        {openNeeds.length === 0 ? (
          <p className="rounded-xl border border-dashed border-input p-4 text-sm text-ink-2">
            No open roles.{' '}
            {canManage ? (
              <Link href={`/projects/${projectSlug}?tab=needs`} className="font-semibold text-primary hover:underline">
                Add a need
              </Link>
            ) : (
              'Check the Needs tab for small ways to help.'
            )}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {openNeeds.map((n) => {
              const size = needSize(n);
              return (
                <li
                  key={n.id}
                  style={lensStyle(n.disciplineSlug)}
                  className="flex flex-col items-start gap-3 rounded-xl border-2 border-dashed border-[hsl(var(--lens-h)_45%_60%/0.6)] bg-card/60 p-4"
                >
                  <div className="flex w-full items-center gap-2.5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[hsl(var(--lens-h)_45%_55%/0.7)] text-[hsl(var(--lens-h)_55%_35%)] dark:text-[hsl(var(--lens-h)_70%_80%)]">
                      <LensIcon slug={n.disciplineSlug} className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="t-caption">{getDiscipline(n.disciplineSlug).short} wanted</p>
                      <p className="text-sm font-semibold leading-snug">{n.title}</p>
                    </div>
                  </div>
                  {size && (
                    <p className="t-caption">
                      <span className="font-semibold text-foreground">{size}</span> · {SIZE_META[size].estimate}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    <ClaimDialog need={n} projectId={projectId} userId={userId} isMember={isMember} loginHref={loginHref} />
                  </div>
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
