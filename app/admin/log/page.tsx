import type { Metadata } from 'next';
import Link from 'next/link';
import { LOG_ACTION_LABELS, logActionLabel } from '@/lib/people/moderation';
import { ideaHref } from '@/lib/people/links';
import { Empty, PageHead, When, fieldCls, btnPrimary } from '@/components/admin/ui';
import { requireStaffPage } from '../guard';

export const metadata: Metadata = { title: 'Moderation log — build4good' };

type Row = {
  id: number; action: string; item_type: string | null; item_id: string | null; reason: string | null;
  meta: Record<string, unknown> | null; created_at: string;
  actor: { name: string | null; handle: string | null } | null;
  project: { slug: string; title: string } | null;
};
const PAGE = 50;

export default async function AdminLogPage({ searchParams }: { searchParams: Promise<{ action?: string; before?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireStaffPage('/admin/log');
  const action = sp.action && sp.action in LOG_ACTION_LABELS ? sp.action : '';
  const before = Number(sp.before);

  let q = supabase
    .from('moderation_log')
    .select('id, action, item_type, item_id, reason, meta, created_at, actor:users!moderation_log_actor_id_fkey(name, handle), project:projects(slug, title)')
    .order('id', { ascending: false })
    .limit(PAGE + 1);
  if (action) q = q.eq('action', action);
  if (Number.isInteger(before) && before > 0) q = q.lt('id', before);
  const { data } = await q;
  const rows = (data ?? []) as unknown as Row[];
  const page = rows.slice(0, PAGE);
  const next = rows.length > PAGE ? page[page.length - 1].id : null;

  return (
    <div className="py-8">
      <PageHead title="Moderation log">Every moderator and system action, newest first. Entries are append-only.</PageHead>
      <form method="get" className="mb-6 flex flex-wrap items-end gap-2">
        <label htmlFor="action" className="sr-only">Filter by action</label>
        <select id="action" name="action" defaultValue={action} className={`${fieldCls} h-9`}>
          <option value="">All actions</option>
          {Object.entries(LOG_ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="submit" className={`${btnPrimary} h-9`}>Filter</button>
      </form>
      {page.length === 0 ? (
        <Empty>No log entries yet.</Empty>
      ) : (
        <ol className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-card/50">
          {page.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 p-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{logActionLabel(r.action)}</p>
                <p className="text-xs text-muted-foreground"><When iso={r.created_at} /></p>
              </div>
              <p className="text-xs text-muted-foreground">
                By {r.actor ? (r.actor.name ?? r.actor.handle ?? 'a moderator') : 'the system'}
                {r.item_type ? ` · ${r.item_type}` : ''}
                {r.project && <> · <Link href={ideaHref(r.project.slug)} className="text-primary hover:underline">{r.project.title}</Link></>}
              </p>
              {r.reason && <p className="text-sm">{r.reason}</p>}
            </li>
          ))}
        </ol>
      )}
      {next && (
        <p className="mt-6 text-right text-sm">
          <Link href={`/admin/log?${new URLSearchParams({ ...(action && { action }), before: String(next) })}`} className="text-primary hover:underline">Older entries</Link>
        </p>
      )}
    </div>
  );
}
