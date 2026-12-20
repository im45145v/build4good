import type { Metadata } from 'next';
import Link from 'next/link';
import { isSanctionActive } from '@/lib/people/moderation';
import { revokeSanction } from '@/lib/actions/moderation';
import { btnGhost, Card, Empty, Flash, PageHead, When } from '@/components/admin/ui';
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

  const item = (r: Row, canRevoke: boolean) => (
    <Card key={r.id} className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            <span className="mr-2 rounded-full border border-border/70 px-2 py-0.5 text-xs uppercase">{r.kind}</span>
            {r.member ? <Link href={`/u/${r.member.handle}`} className="hover:text-primary">{r.member.name ?? r.member.handle}</Link> : 'Unknown member'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{r.reason}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            From <When iso={r.starts_at} />
            {r.ends_at ? <> until <When iso={r.ends_at} /></> : r.kind === 'warning' ? '' : ' until revoked'}
            {r.issuer ? ` · by ${r.issuer.name ?? r.issuer.handle}` : ''}
            {r.revoked_at ? <> · lifted <When iso={r.revoked_at} /></> : null}
          </p>
        </div>
        {canRevoke && (
          <form action={revokeSanction}>
            <input type="hidden" name="sanction_id" value={r.id} />
            <input type="hidden" name="back" value="/admin/sanctions" />
            <button type="submit" className={btnGhost}>Lift sanction</button>
          </form>
        )}
      </div>
    </Card>
  );

  return (
    <div className="py-8">
      <PageHead title="Sanctions">
        Warnings are informational. Mutes block posting; suspensions block sign-in actions. To add one, find the member
        in <Link href="/admin/users" className="text-primary hover:underline">Members</Link>.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">Active ({active.length})</h2>
      {active.length === 0 ? <Empty>No active sanctions.</Empty> : <ul className="flex flex-col gap-3">{active.map((r) => item(r, true))}</ul>}
      <h2 className="mb-3 mt-10 text-sm font-medium uppercase tracking-wide text-muted-foreground">History ({past.length})</h2>
      {past.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : <ul className="flex flex-col gap-3">{past.map((r) => item(r, false))}</ul>}
    </div>
  );
}
