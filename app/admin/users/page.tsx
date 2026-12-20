import type { Metadata } from 'next';
import Link from 'next/link';
import { sanctionUser, setUserStanding } from '@/lib/actions/moderation';
import { isSanctionActive, SANCTION_DURATIONS } from '@/lib/people/moderation';
import { trustLabel } from '@/lib/people/profile';
import { Gavel, Search } from 'lucide-react';
import { btnDanger, btnGhost, btnPrimary, Card, Empty, fieldCls, Flash, PageHead, RoleBadge, TrustBadge, When } from '@/components/admin/ui';
import ConfirmSubmit from '@/components/admin/confirm-submit';
import { Avatar } from '@/components/brand/avatar';
import { Chip } from '@/components/ui/chip';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/input';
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

  const kindOptions = [
    { value: 'warning', label: 'Warn' },
    { value: 'mute', label: 'Mute' },
    { value: 'suspend', label: 'Suspend' },
  ];
  const durationOptions = SANCTION_DURATIONS.map((d) => ({ value: d.value, label: d.label }));

  return (
    <div>
      <PageHead title="Members">
        Look up a member by handle or name{role === 'admin' ? ' or email' : ''}, then warn, mute or suspend them
        {role === 'admin' ? ', or change their role and trust level' : ''}. Always give a reason: it is shown to them.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <form method="get" role="search" className="mb-8 flex flex-wrap gap-2">
        <label htmlFor="q" className="sr-only">Find a member</label>
        <div className="relative min-w-0 flex-1 basis-72 sm:max-w-md">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input id="q" name="q" defaultValue={q} minLength={2} maxLength={80} placeholder={role === 'admin' ? 'Handle, name or email' : 'Handle or name'} className={`${fieldCls} h-10 pl-9`} />
        </div>
        <button type="submit" className={`${btnPrimary} h-10`}>Find member</button>
      </form>

      {q.length < 2 && (
        <Empty art="people" title="Find someone to review">
          Search by handle or name to see their standing and active sanctions, and to take action when it is needed.
        </Empty>
      )}
      {q.length >= 2 && members.length === 0 && (
        <Empty art="no-results" title="No members match that">
          Check the spelling, or try just the start of their handle.
        </Empty>
      )}
      <ul className="grid gap-4">
        {members.map((m) => {
          const s = standing.get(m.id);
          const active = sanctions.filter((x) => x.user_id === m.id);
          const who = m.name ?? m.handle;
          return (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="flex min-w-0 gap-3.5">
                  <Avatar seed={m.handle} name={who} size={48} />
                  <div className="grid min-w-0 gap-1">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <Link href={`/u/${m.handle}`} className="t-h4 hover:text-primary">{who}</Link>
                      <span className="t-caption text-ink-3">@{m.handle}</span>
                    </p>
                    {m.email && <p className="t-caption break-all text-ink-3">{m.email}</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <RoleBadge admin={s?.is_admin} moderator={s?.is_moderator} />
                      <TrustBadge level={m.trust_level} label={trustLabel(m.trust_level)} />
                      <span className="t-caption text-ink-3">Joined <When iso={m.created_at} /></span>
                    </div>
                  </div>
                </div>
                {active.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" aria-label="Active sanctions">
                    {active.map((a, i) => (
                      <Chip key={i} tone="danger" icon={<Gavel aria-hidden />} title={a.reason}>
                        Active {a.kind}
                      </Chip>
                    ))}
                  </div>
                )}
              </div>

              <form action={sanctionUser} className="mt-5 grid gap-3 border-t border-dashed border-input pt-4">
                <input type="hidden" name="user_id" value={m.id} />
                <input type="hidden" name="back" value="/admin/users" />
                <p className="t-small font-semibold">Take action</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Segmented name="kind" label="Action" size="sm" defaultValue="warning" options={kindOptions} />
                  <Segmented name="duration" label="Duration" size="sm" defaultValue="7" options={durationOptions} />
                </div>
                <p className="t-caption -mt-1 text-ink-3">Duration is ignored for warnings.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`r-${m.id}`}>Reason</label>
                  <input id={`r-${m.id}`} name="reason" required minLength={3} maxLength={1000} placeholder="Reason, shown to the member" className={`${fieldCls} min-w-52 flex-1`} />
                  <ConfirmSubmit
                    triggerClassName={btnDanger}
                    label="Apply"
                    icon={<Gavel aria-hidden />}
                    title={`Apply this to ${who}?`}
                    description="Mutes block posting and suspensions block acting on the site. It starts now, the member sees your reason, and you can lift it any time from Sanctions."
                    confirmLabel="Apply sanction"
                    onlyWhen={{ field: 'kind', notEqual: 'warning' }}
                  />
                </div>
              </form>

              {role === 'admin' && (
                <form action={setUserStanding} className="mt-4 flex flex-wrap items-end gap-3 border-t border-dashed border-input pt-4">
                  <input type="hidden" name="user_id" value={m.id} />
                  <div className="grid gap-1">
                    <label htmlFor={`mod-${m.id}`} className="t-caption font-semibold text-ink-2">Moderator</label>
                    <Select id={`mod-${m.id}`} name="is_moderator" defaultValue={s?.is_moderator ? 'true' : 'false'} className="h-9 w-28">
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </Select>
                  </div>
                  <div className="grid gap-1">
                    <label htmlFor={`trust-${m.id}`} className="t-caption font-semibold text-ink-2">Trust level</label>
                    <Select id={`trust-${m.id}`} name="trust_level" defaultValue={String(m.trust_level)} className="h-9 w-48">
                      <option value="0">0 New</option>
                      <option value="1">1 Member</option>
                      <option value="2">2 Trusted</option>
                      <option value="3">3 Steward (manual)</option>
                    </Select>
                  </div>
                  <button type="submit" className={btnGhost}>Save role</button>
                </form>
              )}
            </Card>
          );
        })}
      </ul>
    </div>
  );
}
