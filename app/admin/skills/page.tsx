import type { Metadata } from 'next';
import { approveSkillRequest, rejectSkillRequest } from '@/lib/actions/moderation';
import { Check, X } from 'lucide-react';
import { btnGhost, btnPrimary, Empty, fieldCls, Flash, PageHead, Row, Rows, When } from '@/components/admin/ui';
import { Select } from '@/components/ui/input';
import { Avatar } from '@/components/brand/avatar';
import { requireAdminPage } from '../guard';

export const metadata: Metadata = { title: 'Skill requests — build4good' };

type Row = {
  id: string; label: string; discipline_id: number | null; created_at: string;
  requester: { name: string | null; handle: string } | null;
};

export default async function AdminSkillsPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdminPage('/admin/skills');
  const [reqRes, discRes] = await Promise.all([
    supabase
      .from('skill_requests')
      .select('id, label, discipline_id, created_at, requester:users(name, handle)')
      .eq('status', 'pending')
      .order('created_at')
      .limit(100),
    supabase.from('disciplines').select('id, label').order('sort_order'),
  ]);
  const rows = (reqRes.data ?? []) as unknown as Row[];
  const disciplines = (discRes.data ?? []) as { id: number; label: string }[];

  return (
    <div>
      <PageHead title="Skill requests" count={rows.length}>
        Approve a suggestion to add it to the skills taxonomy. You can fix the name and field first.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      {rows.length === 0 ? <Empty>No pending skill suggestions. Members can suggest skills from their profile.</Empty> : (
        <Rows>
          {rows.map((r) => {
            const who = r.requester?.name ?? r.requester?.handle ?? 'Someone';
            return (
              <Row key={r.id} className="grid gap-3">
                <p className="t-caption flex items-center gap-2 text-ink-3">
                  <Avatar seed={r.requester?.handle ?? who} name={who} size={20} />
                  {who} suggested this, <When iso={r.created_at} />
                </p>
                <form action={approveSkillRequest} className="grid gap-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,14rem)_auto_auto] sm:items-center">
                  <input type="hidden" name="request_id" value={r.id} />
                  <label className="sr-only" htmlFor={`l-${r.id}`}>Skill name</label>
                  <input id={`l-${r.id}`} name="label" defaultValue={r.label} maxLength={60} className={fieldCls} />
                  <label className="sr-only" htmlFor={`d-${r.id}`}>Field</label>
                  <Select id={`d-${r.id}`} name="discipline_id" defaultValue={r.discipline_id ?? ''} required className="h-9">
                    <option value="" disabled>Choose a field</option>
                    {disciplines.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </Select>
                  <button type="submit" className={btnPrimary}><Check aria-hidden />Approve</button>
                  <button type="submit" formAction={rejectSkillRequest} formNoValidate className={btnGhost}><X aria-hidden />Reject</button>
                </form>
              </Row>
            );
          })}
        </Rows>
      )}
    </div>
  );
}
