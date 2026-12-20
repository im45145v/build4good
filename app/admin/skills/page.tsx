import type { Metadata } from 'next';
import { approveSkillRequest, rejectSkillRequest } from '@/lib/actions/moderation';
import { btnGhost, btnPrimary, Card, Empty, fieldCls, Flash, PageHead, When } from '@/components/admin/ui';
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
    <div className="py-8">
      <PageHead title="Skill requests">Approve a suggestion to add it to the skills taxonomy. You can fix the name and field first.</PageHead>
      <Flash done={sp.done} error={sp.error} />
      {rows.length === 0 ? <Empty>No pending skill suggestions.</Empty> : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <Card key={r.id} className="p-4">
              <p className="text-xs text-muted-foreground">{r.requester?.name ?? r.requester?.handle ?? 'Someone'} · <When iso={r.created_at} /></p>
              <form action={approveSkillRequest} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="request_id" value={r.id} />
                <label className="sr-only" htmlFor={`l-${r.id}`}>Skill name</label>
                <input id={`l-${r.id}`} name="label" defaultValue={r.label} maxLength={60} className={`${fieldCls} w-56`} />
                <label className="sr-only" htmlFor={`d-${r.id}`}>Field</label>
                <select id={`d-${r.id}`} name="discipline_id" defaultValue={r.discipline_id ?? ''} required className={fieldCls}>
                  <option value="" disabled>Choose a field</option>
                  {disciplines.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </select>
                <button type="submit" className={btnPrimary}>Approve</button>
                <button type="submit" formAction={rejectSkillRequest} formNoValidate className={btnGhost}>Reject</button>
              </form>
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
