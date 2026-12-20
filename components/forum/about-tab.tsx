import { ExternalLink, HandHeart } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Prose } from '@/components/ui/prose';
import { buttonVariants } from '@/components/ui/button';
import FlagButton from '@/components/flag-button';
import MarkdownLite from '@/components/project/markdown-lite';
import FactSheet from '@/components/project/fact-sheet';
import ManagePanel from '@/components/project/manage-panel';
import Team, { type TeamMember, type TeamRole } from '@/components/project/team';
import ActivityTimeline from '@/components/project/activity-timeline';
import type { ActivityEntry } from '@/components/project/activity-describe';
import WebhookSettings from '@/components/project/webhook-settings';

export type AboutProject = {
  id: string;
  slug: string;
  title: string;
  body: string | null;
  status: string;
  help_needed: string[] | null;
  features: string[] | null;
  tech_stack: string[] | null;
  existing_repo_url: string | null;
  proposer: TeamMember | null;
};

/** About tab: the idea in full, fact sheet, team, settings and history. */
export default function AboutTab({
  project,
  roles,
  activity,
  userNames,
  canManage,
  canEdit,
}: {
  project: AboutProject;
  roles: TeamRole[];
  activity: ActivityEntry[];
  userNames: Record<string, string>;
  canManage: boolean;
  canEdit: boolean;
}) {
  const helpNeeded = project.help_needed ?? [];
  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-10">
        <section aria-labelledby="about-heading">
          <h2 id="about-heading" className="t-h2">
            About this idea
          </h2>
          {project.body ? (
            <MarkdownLite text={project.body} className="prose-b4g mt-4" />
          ) : (
            <p className="mt-3 text-sm text-ink-2">
              The proposer has not written a longer description yet. Ask a question in the discussion.
            </p>
          )}
        </section>

        {helpNeeded.length > 0 && (
          <section aria-labelledby="help-heading">
            <h3 id="help-heading" className="t-h4">
              Kinds of help mentioned
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {helpNeeded.map((item) => (
                <Chip key={item} tone="marker">
                  {item}
                </Chip>
              ))}
            </div>
            <a
              href={`/projects/${project.slug}?tab=needs`}
              className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-4`}
            >
              <HandHeart className="size-4" aria-hidden />
              See what is needed
            </a>
          </section>
        )}

        <FactSheet
          projectId={project.id}
          features={project.features ?? []}
          techStack={project.tech_stack ?? []}
          canEdit={canEdit}
        />

        {canManage && <WebhookSettings projectId={project.id} />}

        <ActivityTimeline entries={activity} userNames={userNames} />
      </div>

      <div className="flex flex-col gap-4 md:sticky md:top-[8.25rem] md:self-start">
        {canManage && <ManagePanel projectId={project.id} status={project.status} />}
        <Card className="p-4">
          {project.existing_repo_url && (
            <a
              href={project.existing_repo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <ExternalLink className="size-4" aria-hidden />
              Existing repository
            </a>
          )}
          <Team
            projectId={project.id}
            proposer={project.proposer}
            roles={roles}
            canManage={canManage}
          />
          <div className="mt-4">
            <FlagButton itemType="project" itemId={project.id} />
          </div>
        </Card>
      </div>
    </div>
  );
}
