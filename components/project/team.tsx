import { Crown, PenLine, Wrench } from 'lucide-react';
import { Avatar } from '@/components/brand/avatar';
import GrantEditor from '@/components/project/grant-editor';

export type TeamMember = {
  id: string;
  name: string | null;
  github_username: string | null;
  avatar_url: string | null;
};

export type TeamRole = {
  role: string;
  user: TeamMember | null;
};

function displayName(m: TeamMember) {
  return m.name ?? m.github_username ?? 'Someone';
}

export default function Team({
  projectId,
  proposer,
  roles,
  canManage,
}: {
  projectId: string;
  proposer: TeamMember | null;
  roles: TeamRole[];
  canManage: boolean;
}) {
  const seen = new Set<string>(proposer ? [proposer.id] : []);
  const rows: { member: TeamMember; label: string; icon: typeof Crown }[] = [];
  if (proposer) rows.push({ member: proposer, label: 'Proposer', icon: Crown });
  for (const r of roles) {
    if (!r.user || seen.has(r.user.id + r.role)) continue;
    if (r.role === 'maintainer' && seen.has(r.user.id)) continue;
    seen.add(r.user.id + r.role);
    rows.push({
      member: r.user,
      label: r.role === 'maintainer' ? 'Maintainer' : 'Fact editor',
      icon: r.role === 'maintainer' ? Wrench : PenLine,
    });
  }

  if (rows.length === 0 && !canManage) return null;

  return (
    <div className="not-first:mt-5 not-first:border-t not-first:border-dashed not-first:border-input not-first:pt-4">
      <h3 className="t-h4">Team</h3>
      <ul className="mt-2 space-y-2">
        {rows.map(({ member, label, icon: Icon }) => (
          <li key={member.id + label} className="flex items-center gap-2.5">
            <Avatar seed={member.id} name={displayName(member)} src={member.avatar_url} size={32} />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm">{displayName(member)}</p>
              <p className="flex items-center gap-1 text-[0.7rem] text-ink-2">
                <Icon className="size-3" />
                {label}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {canManage && <GrantEditor projectId={projectId} />}
    </div>
  );
}
