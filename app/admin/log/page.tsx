import type { Metadata } from 'next';
import Link from 'next/link';
import { LOG_ACTION_LABELS, logActionLabel } from '@/lib/people/moderation';
import { ideaHref } from '@/lib/people/links';
import { Empty, PageHead, TypePill, When, btnGhost, btnPrimary } from '@/components/admin/ui';
import { Select } from '@/components/ui/input';
import { Avatar } from '@/components/brand/avatar';
import { cn } from 'cn';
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
    <div>
      <PageHead title="Moderation log">Every moderator and system action, newest first. Entries are append-only.</PageHead>
      <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
        <label htmlFor="action" className="sr-only">Filter by action</label>
        <div className="w-64 max-w-full">
          <Select id="action" name="action" defaultValue={action} className="h-9">
            <option value="">All actions</option>
            {Object.entries(LOG_ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <button type="submit" className={btnPrimary}>Filter</button>
        {action && <Link href="/admin/log" className="text-sm font-semibold text-primary hover:underline">Clear</Link>}
      </form>
      {page.length === 0 ? (
        <Empty title={action ? 'No entries for that action' : 'The log is empty'}>
          {action ? 'Try another action, or clear the filter.' : 'Moderator and system actions are recorded here as they happen.'}
        </Empty>
      ) : (
        <ol className="relative ml-3 grid gap-0 border-l border-border">
          {page.map((r) => {
            const tone = actionTone(r.action);
            const who = r.actor ? (r.actor.name ?? r.actor.handle ?? 'A moderator') : 'The system';
            return (
              <li key={r.id} className="relative pb-5 pl-6 last:pb-0">
                <span
                  aria-hidden
                  className={cn(
                    'absolute -left-[0.4375rem] top-1.5 size-3.5 rounded-full border-2 border-background',
                    tone === 'danger' ? 'bg-destructive' : tone === 'good' ? 'bg-success' : tone === 'system' ? 'bg-marker' : 'bg-primary'
                  )}
                />
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <p className="text-sm font-semibold">{logActionLabel(r.action)}</p>
                  <p className="t-caption text-ink-3"><When iso={r.created_at} /></p>
                </div>
                <p className="t-caption mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ink-3">
                  {r.actor && <Avatar seed={r.actor.handle ?? who} name={who} size={18} />}
                  <span>{who}</span>
                  {r.item_type && <TypePill type={r.item_type} className="!py-0 text-[0.6875rem]" />}
                  {r.project && <Link href={ideaHref(r.project.slug)} className="font-medium text-primary hover:underline">{r.project.title}</Link>}
                </p>
                {r.reason && <p className="mt-1.5 max-w-[70ch] rounded-md bg-sunken px-3 py-2 text-sm text-ink-2">{r.reason}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {next && (
        <p className="mt-8 text-right text-sm">
          <Link href={`/admin/log?${new URLSearchParams({ ...(action && { action }), before: String(next) })}`} className={btnGhost}>Older entries</Link>
        </p>
      )}
    </div>
  );
}

function actionTone(a: string): 'danger' | 'good' | 'system' | 'neutral' {
  if (/^(hide|sanction_(mute|suspend)|attestation_(rejected|revoked))/.test(a)) return 'danger';
  if (/^(unhide|sanction_revoked|attestation_verified)/.test(a)) return 'good';
  if (/^auto_/.test(a)) return 'system';
  return 'neutral';
}
