import { Avatar } from '@/components/brand/avatar';
import { LensRing } from '@/components/brand/lens-motifs';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import TagBadge from '@/components/tag-badge';
import { StatusBadge, StatusStepper } from '@/components/project/status';
import { relativeTime } from '@/components/project/time';
import type { TeamMember } from '@/components/project/team';

type Props = {
  title: string;
  summary: string;
  status: string;
  createdAt: string;
  proposer: TeamMember | null;
  tags: { slug: string; label: string }[];
  lensSlugs: string[];
  threadCount: number;
  upvoteCount: number;
};

function Fact({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="font-display text-2xl font-semibold leading-none t-num" style={{ fontVariationSettings: '"SOFT" 60, "opsz" 72' }}>
        {value}
      </span>
      <span className="t-caption">{label}</span>
    </div>
  );
}

/** Idea header: crumbs, status + tags, serif title, lead, proposer, coverage summary, lifecycle rail. */
export default function ProjectHeader({ title, summary, status, createdAt, proposer, tags, lensSlugs, threadCount, upvoteCount }: Props) {
  const name = proposer?.name ?? proposer?.github_username ?? null;
  const lenses = new Set(lensSlugs).size;
  return (
    <header className="mb-8 grid gap-5 border-b border-dashed border-input pb-7 sm:mb-10">
      <Breadcrumbs items={[{ label: 'Ideas', href: '/' }, { label: title }]} className="[&_[aria-current=page]]:max-w-[40ch] [&_[aria-current=page]]:truncate" />

      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} size="md" />
          {tags.map((t) => (
            <TagBadge key={t.slug} slug={t.slug} label={t.label} />
          ))}
        </div>
        <h1
          className="t-display max-w-[24ch] text-[clamp(2.1rem,1.4rem+3vw,3.6rem)]"
          style={{ fontVariationSettings: '"SOFT" 80, "WONK" 1, "opsz" 96' }}
        >
          {title}
        </h1>
        <p className="t-lead max-w-[62ch]">{summary}</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        {name && (
          <div className="flex items-center gap-2.5">
            <Avatar seed={proposer?.id ?? name} name={name} src={proposer?.avatar_url} size={36} />
            <div className="leading-tight">
              <p className="text-sm font-semibold">{name}</p>
              <p className="t-caption">
                Proposed <time dateTime={createdAt} suppressHydrationWarning>{relativeTime(createdAt)}</time>
              </p>
            </div>
          </div>
        )}
        <div className="flex items-center gap-2.5">
          <LensRing slugs={lensSlugs} size={44} />
          <div className="leading-tight">
            <p className="text-sm font-semibold">
              <span className="t-num">{lenses}</span> {lenses === 1 ? 'lens' : 'lenses'} weighing in
            </p>
            <p className="t-caption">{lenses === 0 ? 'Be the first angle' : 'of 16 possible angles'}</p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <Fact value={threadCount} label={threadCount === 1 ? 'thread' : 'threads'} />
          <Fact value={upvoteCount} label={upvoteCount === 1 ? 'upvote' : 'upvotes'} />
        </div>
      </div>

      <StatusStepper status={status} className="max-w-2xl" />
    </header>
  );
}
