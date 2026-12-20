import { Rocket } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import NeedsBoard from '@/components/build/needs-board';
import TeamView, { type TeamMemberView } from '@/components/build/team-view';
import LinksPanel from '@/components/build/links-panel';
import MilestonesPanel from '@/components/build/milestones-panel';
import TaskBoard, { type TaskView } from '@/components/build/task-board';
import LedgerSummary, { type Contributor, type LedgerEntry } from '@/components/build/ledger-summary';
import UpdateComposer from '@/components/build/update-composer';
import UpdateFeed, { type UpdateView } from '@/components/build/update-feed';
import { EmptyBlock } from '@/components/build/ui';
import {
  PERSON_COLS,
  loadDisciplineMaps,
  loadProjectNeeds,
  loadSkillOptions,
  loadViewer,
  toPerson,
} from '@/lib/build/data';
import { overallProgress, milestoneProgress } from '@/lib/build/tasks';
import { updateNudge } from '@/lib/build/updates';
import { personName, type PersonView } from '@/lib/build/types';

// Contract with the project page: each tab is an async server component.
export type TabProps = {
  project: { id: string; slug: string; title: string; status: string };
  userId: string | null;
  canManage: boolean;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

async function loadMembers(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string) {
  const { data } = await supabase
    .from('team_members')
    .select(`user_id, role_label, discipline_id, joined_at, user:users!team_members_user_id_fkey(${PERSON_COLS})`)
    .eq('project_id', projectId)
    .is('left_at', null)
    .order('joined_at', { ascending: true })
    .limit(200);
  return (data ?? []) as Row[];
}

export async function NeedsTab({ project, userId, canManage }: TabProps) {
  const supabase = await createClient();
  const maps = await loadDisciplineMaps(supabase);
  const [viewer, members, skills] = await Promise.all([
    loadViewer(supabase, userId),
    loadMembers(supabase, project.id),
    canManage ? loadSkillOptions(supabase, maps) : Promise.resolve([]),
  ]);
  const needs = await loadProjectNeeds(supabase, { projectId: project.id, userId, canManage, viewer, maps });
  let threads: { id: string; title: string }[] = [];
  if (canManage) {
    const { data } = await supabase
      .from('threads')
      .select('id, title')
      .eq('project_id', project.id)
      .is('hidden_at', null)
      .is('deleted_at', null)
      .order('last_post_at', { ascending: false })
      .limit(50);
    threads = (data ?? []) as { id: string; title: string }[];
  }
  return (
    <NeedsBoard
      needs={needs}
      projectId={project.id}
      projectSlug={project.slug}
      userId={userId}
      memberIds={members.map((m) => m.user_id as string)}
      canManage={canManage}
      skills={skills}
      threads={threads}
      canSuggest={!!userId}
    />
  );
}

export async function TeamTab({ project, userId, canManage }: TabProps) {
  const supabase = await createClient();
  const maps = await loadDisciplineMaps(supabase);
  const [viewer, rows, contribs, proposer] = await Promise.all([
    loadViewer(supabase, userId),
    loadMembers(supabase, project.id),
    supabase.from('project_contributors').select('user_id, contributions').eq('project_id', project.id),
    supabase.from('projects').select('proposer_id').eq('id', project.id).maybeSingle(),
  ]);
  const counts = new Map(((contribs.data ?? []) as Row[]).map((c) => [c.user_id as string, Number(c.contributions)]));
  const proposerId = (proposer.data as Row | null)?.proposer_id as string | undefined;
  const members: TeamMemberView[] = rows
    .map((r): TeamMemberView | null => {
      const person = toPerson(r.user);
      if (!person) return null;
      return {
        person,
        roleLabel: r.role_label,
        disciplineSlug: r.discipline_id ? (maps.byId.get(r.discipline_id) ?? null) : null,
        joinedAt: r.joined_at,
        isProposer: person.id === proposerId,
        contributions: counts.get(person.id) ?? 0,
      };
    })
    .filter((m): m is TeamMemberView => !!m);
  const needs = await loadProjectNeeds(supabase, { projectId: project.id, userId, canManage, viewer, maps });
  return (
    <TeamView
      projectId={project.id}
      projectSlug={project.slug}
      userId={userId}
      canManage={canManage}
      members={members}
      openNeeds={needs.filter((n) => n.status === 'open')}
    />
  );
}

export async function BuildTab({ project, userId, canManage }: TabProps) {
  const supabase = await createClient();
  const maps = await loadDisciplineMaps(supabase);
  const [links, milestones, tasks, members, contribs, recent, isMemberRes] = await Promise.all([
    supabase.from('project_links').select('id, kind, label, url').eq('project_id', project.id).order('position').order('created_at').limit(20),
    supabase.from('milestones').select('id, title, description, due_on, status, position').eq('project_id', project.id).order('position').order('due_on', { nullsFirst: false }).limit(30),
    supabase
      .from('tasks')
      .select('id, title, status, position, due_on, created_at, milestone_id, assignee_id, created_by')
      .eq('project_id', project.id)
      .neq('status', 'cancelled')
      .order('created_at')
      .limit(200),
    loadMembers(supabase, project.id),
    supabase.from('project_contributors').select('user_id, contributions').eq('project_id', project.id).order('contributions', { ascending: false }).limit(12),
    supabase
      .from('contributions')
      .select(`id, kind, note, discipline_id, created_at, user:users!contributions_user_id_fkey(${PERSON_COLS})`)
      .eq('project_id', project.id)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(8),
    userId ? supabase.rpc('is_team_member', { p_project_id: project.id }) : Promise.resolve({ data: false }),
  ]);

  const taskRows = (tasks.data ?? []) as TaskView[];
  const msRows = (milestones.data ?? []) as Row[];
  const msViews = msRows.map((m) => ({
    id: m.id as string,
    title: m.title as string,
    description: (m.description ?? '') as string,
    due_on: (m.due_on ?? null) as string | null,
    status: m.status as 'planned' | 'in_progress' | 'done' | 'dropped',
    progress: milestoneProgress({ id: m.id, status: m.status }, taskRows),
  }));
  const memberList = members
    .map((r) => toPerson(r.user))
    .filter((p): p is PersonView => !!p)
    .map((p) => ({ id: p.id, name: personName(p) }));
  const contribRows = (contribs.data ?? []) as Row[];
  const { data: contribUsers } = contribRows.length
    ? await supabase.from('users').select(PERSON_COLS).in('id', contribRows.map((c) => c.user_id as string))
    : { data: [] as Row[] };
  const userById = new Map(((contribUsers ?? []) as Row[]).map((u) => [u.id as string, u]));
  const contributors: Contributor[] = contribRows.map((c) => ({
    person: toPerson(userById.get(c.user_id as string)),
    contributions: Number(c.contributions),
  }));
  const ledger: LedgerEntry[] = ((recent.data ?? []) as Row[]).map((e) => ({
    id: e.id,
    person: toPerson(e.user),
    kind: e.kind,
    note: e.note ?? null,
    disciplineSlug: e.discipline_id ? (maps.byId.get(e.discipline_id) ?? null) : null,
    created_at: e.created_at,
  }));
  const isMember = !!isMemberRes.data;
  const linkRows = (links.data ?? []) as { id: string; kind: string; label: string; url: string }[];

  if (linkRows.length === 0 && msViews.length === 0 && taskRows.length === 0 && !canManage && !isMember) {
    return (
      <EmptyBlock icon={<Rocket className="size-5" />} title="No build yet.">
        Once the team has a repo, a plan or tasks, they show up here.
      </EmptyBlock>
    );
  }

  return (
    <div className="space-y-8">
      <LinksPanel projectId={project.id} links={linkRows} canEdit={canManage} />
      <MilestonesPanel
        projectId={project.id}
        milestones={msViews}
        overall={overallProgress(msRows as { id: string; status: string }[], taskRows)}
        canEdit={canManage}
      />
      <TaskBoard
        projectId={project.id}
        tasks={taskRows}
        milestones={msViews.filter((m) => m.status !== 'dropped').map((m) => ({ id: m.id, title: m.title }))}
        members={memberList}
        userId={userId}
        isMember={isMember}
        canManage={canManage}
      />
      <LedgerSummary contributors={contributors} recent={ledger} />
    </div>
  );
}

export async function UpdatesTab({ project, userId, canManage }: TabProps) {
  const supabase = await createClient();
  const [{ data }, { data: p }, isMemberRes] = await Promise.all([
    supabase
      .from('project_updates')
      .select(`id, kind, title, body, created_at, edited_at, author:users!project_updates_author_id_fkey(${PERSON_COLS})`)
      .eq('project_id', project.id)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(30),
    supabase.from('projects').select('last_update_at').eq('id', project.id).maybeSingle(),
    userId ? supabase.rpc('is_team_member', { p_project_id: project.id }) : Promise.resolve({ data: false }),
  ]);
  const canPost = canManage || !!isMemberRes.data;
  const updates: UpdateView[] = ((data ?? []) as Row[]).map((u) => ({
    id: u.id,
    kind: u.kind,
    title: u.title,
    body: u.body,
    created_at: u.created_at,
    edited_at: u.edited_at ?? null,
    author: toPerson(u.author),
  }));
  const nudge = updateNudge(project.status, (p as Row | null)?.last_update_at ?? null);
  const nudgeText = nudge.stale
    ? nudge.days === null
      ? 'No updates yet. A short weekly note keeps people coming back: what changed, what is next, where you are stuck.'
      : `It has been ${nudge.days} ${nudge.days === 1 ? 'day' : 'days'} since the last update. A short weekly note keeps people coming back.`
    : undefined;
  return (
    <div className="space-y-6">
      {canPost && <UpdateComposer projectId={project.id} nudge={nudgeText} />}
      {!canPost && nudgeText && nudge.days !== null && (
        <p className="text-sm text-muted-foreground">Last update {nudge.days} days ago.</p>
      )}
      <UpdateFeed updates={updates} projectId={project.id} userId={userId} canManage={canManage} />
    </div>
  );
}
