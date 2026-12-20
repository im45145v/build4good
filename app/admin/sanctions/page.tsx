import type { Metadata } from 'next';
import Link from 'next/link';
import { isSanctionActive } from '@/lib/people/moderation';
import { revokeSanction } from '@/lib/actions/moderation';
import { Ban, TriangleAlert, Undo2, VolumeX } from 'lucide-react';
import { btnGhost, Empty, Flash, ListHeading, PageHead, Row, Rows, When } from '@/components/admin/ui';
import { Avatar } from '@/components/brand/avatar';
import { Chip } from '@/components/ui/chip';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Sanctions — build4good' };

type Row = {
  id: string; kind: string; reason: string; starts_at: string; ends_at: string | null; revoked_at: string | null;
  member: { name: string | null; handle: string } | null;
  issuer: { name: string | null; handle: string } | null;
};

export default async function AdminSanctionsPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStaffPage('/admin/sanctions');
  const { data } = await supabase
    .from('user_sanctions')
    .select('id, kind, reason, starts_at, ends_at, revoked_at, member:users!user_sanctions_user_id_fkey(name, handle), issuer:users!user_sanctions_created_by_fkey(name, handle)')
    .order('created_at', { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];
  const active = rows.filter((r) => isSanctionActive(r));
  const past = rows.filter((r) => !active.includes(r));

  const KIND = {
    warning: { label: 'Warning', Icon: TriangleAlert, tone: 'warning' as const },
    mute: { label: 'Mute', Icon: VolumeX, tone: 'marker' as const },
    suspend: { label: 'Suspension', Icon: Ban, tone: 'danger' as const },
  };

  const item = (r: Row, canRevoke: boolean) => {
    const k = KIND[r.kind as keyof typeof KIND] ?? KIND.warning;
    const who = r.member ? (r.member.name ?? r.member.handle) : 'Unknown member';
    return (
      <Row key={r.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-72 gap-3">
          <Avatar seed={r.member?.handle ?? who} name={who} size={36} />
          <div className="grid min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              {r.member ? <Link href={`/u/${r.member.handle}`} className="font-semibold hover:text-primary">{who}</Link> : <span className="font-semibold">{who}</span>}
              <Chip tone={canRevoke ? k.tone : 'neutral'} icon={<k.Icon aria-hidden />}>{k.label}</Chip>
            </div>
            <p className="text-sm text-ink-2">{r.reason}</p>
            <p className="t-caption text-ink-3">
              From <When iso={r.starts_at} />
              {r.ends_at ? <> until <When iso={r.ends_at} /></> : r.kind === 'warning' ? '' : ' until revoked'}
              {r.issuer ? ` by ${r.issuer.name ?? r.issuer.handle}` : ''}
              {r.revoked_at ? <>, lifted <When iso={r.revoked_at} /></> : null}
            </p>
          </div>
        </div>
        {canRevoke && (
          <form action={revokeSanction}>
            <input type="hidden" name="sanction_id" value={r.id} />
            <input type="hidden" name="back" value="/admin/sanctions" />
            <button type="submit" className={btnGhost}><Undo2 aria-hidden />Lift sanction</button>
          </form>
        )}
      </Row>
    );
  };

  return (
    <div>
      <PageHead title="Sanctions" count={active.length}>
        Warnings are informational. Mutes block posting; suspensions block signing in to act. To add one, find the member
        in <Link href="/admin/users" className="font-semibold text-primary hover:underline">Members</Link>.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <ListHeading count={active.length}>Active</ListHeading>
      {active.length === 0 ? <Empty>No one is muted or suspended. Calm is the goal.</Empty> : <Rows>{active.map((r) => item(r, true))}</Rows>}
      <div className="mt-10">
        <ListHeading count={past.length}>History</ListHeading>
        {past.length === 0 ? <p className="t-small text-ink-3">Expired and lifted sanctions will show here.</p> : <Rows>{past.map((r) => item(r, false))}</Rows>}
      </div>
    </div>
  );
}
