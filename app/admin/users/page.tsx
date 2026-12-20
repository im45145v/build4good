import type { Metadata } from 'next';
import Link from 'next/link';
import { sanctionUser, setUserStanding } from '@/lib/actions/moderation';
import { isSanctionActive, SANCTION_DURATIONS, SANCTION_KINDS } from '@/lib/people/moderation';
import { trustLabel } from '@/lib/people/profile';
import { btnDanger, btnPrimary, Card, Empty, fieldCls, Flash, PageHead, When } from '@/components/admin/ui';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Members — build4good' };

type Member = {
  id: string; handle: string; name: string | null; email?: string | null; trust_level: number; created_at: string;
  is_moderator?: boolean; is_admin?: boolean;
};

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; done?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase, role } = await requireStaffPage('/admin/users');
  const q = (sp.q ?? '').trim().slice(0, 80);

  let members: Member[] = [];
  if (q.length >= 2) {
    if (role === 'admin') {
      // email-aware lookup is an admin-only RPC (migration 0009)
      const { data } = await supabase.rpc('admin_find_users', { p_query: q, p_limit: 25 });
      members = (data ?? []) as Member[];
    } else {
      const safe = q.replace(/[%_\\,()]/g, '');
      const { data } = await supabase
        .from('users')
        .select('id, handle, name, trust_level, created_at')
        .or(`handle.ilike.${safe}%,name.ilike.%${safe}%`)
        .order('created_at', { ascending: false })
        .limit(25);
      members = (data ?? []) as Member[];
    }
  }

  const ids = members.map((m) => m.id);
  const [standingRes, sanctionRes] = await Promise.all([
    ids.length ? supabase.from('users').select('id, is_admin, is_moderator').in('id', ids) : Promise.resolve({ data: [] }),
    ids.length
      ? supabase.from('user_sanctions').select('user_id, kind, ends_at, reason').in('user_id', ids).is('revoked_at', null)
      : Promise.resolve({ data: [] }),
  ]);
  const standing = new Map(((standingRes.data ?? []) as { id: string; is_admin: boolean; is_moderator: boolean }[]).map((s) => [s.id, s]));
  const sanctions = ((sanctionRes.data ?? []) as { user_id: string; kind: string; ends_at: string | null; reason: string }[]).filter(
    (s) => isSanctionActive(s)
  );

  return (
    <div className="py-8">
      <PageHead title="Members">
        Look up a member by handle or name{role === 'admin' ? ' or email' : ''}, then warn, mute or suspend them
        {role === 'admin' ? ', or change their role and trust level' : ''}. Always give a reason: it is shown to them.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <form method="get" role="search" className="mb-6 flex flex-wrap gap-2">
        <label htmlFor="q" className="sr-only">Find a member</label>
        <input id="q" name="q" defaultValue={q} minLength={2} maxLength={80} placeholder={role === 'admin' ? 'Handle, name or email' : 'Handle or name'} className={`${fieldCls} h-9 w-72`} />
        <button type="submit" className={`${btnPrimary} h-9`}>Find</button>
      </form>

      {q.length >= 2 && members.length === 0 && <Empty>No members match that search.</Empty>}
      <ul className="flex flex-col gap-4">
        {members.map((m) => {
          const s = standing.get(m.id);
          const active = sanctions.filter((x) => x.user_id === m.id);
          return (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">
                    <Link href={`/u/${m.handle}`} className="hover:text-primary">{m.name ?? m.handle}</Link>
                    <span className="ml-2 text-xs font-normal text-muted-foreground">@{m.handle}</span>
                  </p>
                  {m.email && <p className="text-xs text-muted-foreground">{m.email}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {trustLabel(m.trust_level)} · joined <When iso={m.created_at} />
                    {s?.is_admin ? ' · admin' : s?.is_moderator ? ' · moderator' : ''}
                  </p>
                </div>
                {active.length > 0 && (
                  <p className="rounded-lg bg-destructive/10 px-2.5 py-1 text-xs text-destructive">
                    Active: {active.map((a) => a.kind).join(', ')}
                  </p>
                )}
              </div>

              <form action={sanctionUser} className="mt-4 grid gap-2 sm:grid-cols-[auto_auto_1fr_auto]">
                <input type="hidden" name="user_id" value={m.id} />
                <input type="hidden" name="back" value="/admin/users" />
                <label className="sr-only" htmlFor={`k-${m.id}`}>Action</label>
                <select id={`k-${m.id}`} name="kind" className={fieldCls} defaultValue="warning">
                  {SANCTION_KINDS.map((k) => <option key={k} value={k}>{k === 'warning' ? 'Warn' : k === 'mute' ? 'Mute' : 'Suspend'}</option>)}
                </select>
                <label className="sr-only" htmlFor={`d-${m.id}`}>Duration</label>
                <select id={`d-${m.id}`} name="duration" className={fieldCls} defaultValue="7" aria-describedby={`dh-${m.id}`}>
                  {SANCTION_DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
                <label className="sr-only" htmlFor={`r-${m.id}`}>Reason</label>
                <input id={`r-${m.id}`} name="reason" required minLength={3} maxLength={1000} placeholder="Reason, shown to the member" className={fieldCls} />
                <button type="submit" className={btnDanger}>Apply</button>
                <p id={`dh-${m.id}`} className="text-xs text-muted-foreground sm:col-span-4">Duration is ignored for warnings.</p>
              </form>

              {role === 'admin' && (
                <form action={setUserStanding} className="mt-3 flex flex-wrap items-end gap-2 border-t border-border/70 pt-3">
                  <input type="hidden" name="user_id" value={m.id} />
                  <label className="text-xs text-muted-foreground">
                    Moderator
                    <select name="is_moderator" defaultValue={s?.is_moderator ? 'true' : 'false'} className={`${fieldCls} ml-2`}>
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </select>
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Trust level
                    <select name="trust_level" defaultValue={String(m.trust_level)} className={`${fieldCls} ml-2`}>
                      <option value="0">0 New</option>
                      <option value="1">1 Member</option>
                      <option value="2">2 Trusted</option>
                      <option value="3">3 Steward (manual)</option>
                    </select>
                  </label>
                  <button type="submit" className={`${btnPrimary}`}>Save role</button>
                </form>
              )}
            </Card>
          );
        })}
      </ul>
    </div>
  );
}
