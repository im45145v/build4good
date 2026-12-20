import { Crown, PenLine, Wrench } from 'lucide-react';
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

function Avatar({ member }: { member: TeamMember }) {
  const name = displayName(member);
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  if (member.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={member.avatar_url}
        alt=""
        width={28}
        height={28}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="size-7 rounded-full bg-muted object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex size-7 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground"
    >
      {initials || '?'}
    </span>
  );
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
    <div className="mt-6 border-t border-border/70 pt-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Team
      </p>
      <ul className="mt-2 space-y-2">
        {rows.map(({ member, label, icon: Icon }) => (
          <li key={member.id + label} className="flex items-center gap-2.5">
            <Avatar member={member} />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm">{displayName(member)}</p>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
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
