import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, EyeOff, Flag, X } from 'lucide-react';
import { resolveFlag } from '@/lib/actions/moderation';
import { hideAndResolve } from '@/components/admin/actions';
import { requireAdminPage } from '../guard';

export const metadata: Metadata = { title: 'Flags — build4good' };

type FlagRow = {
  id: string;
  item_type: 'project' | 'comment';
  item_id: string;
  reason: string;
  created_at: string;
  reporter: { name: string | null; github_username: string | null; email: string | null } | null;
};

type ProjectPreview = { id: string; slug: string; title: string; summary: string; hidden_at?: string | null };
type CommentPreview = {
  id: string;
  body: string;
  project: { slug: string; title: string } | null;
};

const btn =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring';

export default async function AdminFlagsPage() {
  const { supabase } = await requireAdminPage('/admin/flags');

  let res = await supabase
    .from('flags')
    .select(
      'id, item_type, item_id, reason, created_at, reporter:users!flags_user_id_fkey(name, github_username, email)'
    )
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(100);
  // Pre-migration fallback: no status column yet.
  if (res.error) {
    res = await supabase
      .from('flags')
      .select(
        'id, item_type, item_id, reason, created_at, reporter:users!flags_user_id_fkey(name, github_username, email)'
      )
      .order('created_at', { ascending: false })
      .limit(100);
  }
  const flags = (res.data ?? []) as unknown as FlagRow[];

  const projectIds = [...new Set(flags.filter((f) => f.item_type === 'project').map((f) => f.item_id))];
  const commentIds = [...new Set(flags.filter((f) => f.item_type === 'comment').map((f) => f.item_id))];

  const [projectsRes, commentsRes] = await Promise.all([
    projectIds.length
      ? supabase.from('projects').select('id, slug, title, summary').in('id', projectIds)
      : Promise.resolve({ data: [] }),
    commentIds.length
      ? supabase
          .from('comments')
          .select('id, body, project:projects(slug, title)')
          .in('id', commentIds)
      : Promise.resolve({ data: [] }),
  ]);

  const projects = new Map(((projectsRes.data ?? []) as ProjectPreview[]).map((p) => [p.id, p]));
  const comments = new Map(
    ((commentsRes.data ?? []) as unknown as CommentPreview[]).map((c) => [c.id, c])
  );

  const counts = new Map<string, number>();
  for (const f of flags) {
    const key = `${f.item_type}:${f.item_id}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return (
    <div className="py-8">
      <header className="mb-6">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Open flags</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {flags.length} open {flags.length === 1 ? 'report' : 'reports'}, newest first.
        </p>
      </header>

      {flags.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-muted-foreground">
          Inbox zero. Nothing to review.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {flags.map((flag) => {
            const count = counts.get(`${flag.item_type}:${flag.item_id}`) ?? 1;
            const project = flag.item_type === 'project' ? projects.get(flag.item_id) : null;
            const comment = flag.item_type === 'comment' ? comments.get(flag.item_id) : null;
            const reporter =
              flag.reporter?.name ?? flag.reporter?.github_username ?? flag.reporter?.email ?? 'Unknown';
            const href = project
              ? `/projects/${project.slug}`
              : comment?.project
                ? `/projects/${comment.project.slug}`
                : null;

            return (
              <li key={flag.id} className="rounded-2xl border border-border/70 bg-card/50 p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
                    <Flag className="size-3" />
                    {flag.item_type}
                  </span>
                  {count > 1 && (
                    <span className="rounded-full border border-border/70 px-2 py-0.5">
                      {count} flags on this item
                    </span>
                  )}
                  <span>
                    by {reporter} ·{' '}
                    <time dateTime={flag.created_at}>
                      {new Date(flag.created_at).toLocaleString('en', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </time>
                  </span>
                </div>

                <blockquote className="mt-3 border-l-2 border-destructive/40 pl-3 text-sm">
                  {flag.reason}
                </blockquote>

                <div className="mt-3 rounded-xl bg-muted/50 p-3 text-sm">
                  {project ? (
                    <>
                      <p className="font-medium">{project.title}</p>
                      <p className="mt-1 line-clamp-3 text-muted-foreground">{project.summary}</p>
                    </>
                  ) : comment ? (
                    <>
                      <p className="line-clamp-4 whitespace-pre-line text-muted-foreground">
                        {comment.body}
                      </p>
                      {comment.project && (
                        <p className="mt-1 text-xs">on {comment.project.title}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-muted-foreground">Target no longer exists.</p>
                  )}
                  {href && (
                    <Link href={href} className="mt-2 inline-block text-xs text-primary hover:underline">
                      Open in context
                    </Link>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <form action={hideAndResolve} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="flag_id" value={flag.id} />
                    <input type="hidden" name="item_type" value={flag.item_type} />
                    <input type="hidden" name="item_id" value={flag.item_id} />
                    <label className="sr-only" htmlFor={`reason-${flag.id}`}>
                      Reason for hiding
                    </label>
                    <input
                      id={`reason-${flag.id}`}
                      name="reason"
                      required
                      minLength={3}
                      maxLength={300}
                      placeholder="Reason for hiding"
                      className="h-8 w-52 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    />
                    <button type="submit" className={`${btn} bg-destructive/10 text-destructive hover:bg-destructive/20`}>
                      <EyeOff className="size-3.5" />
                      Hide &amp; mark actioned
                    </button>
                  </form>
                  <form action={resolveFlag}>
                    <input type="hidden" name="flag_id" value={flag.id} />
                    <input type="hidden" name="resolution" value="actioned" />
                    <button type="submit" className={`${btn} bg-primary text-primary-foreground hover:bg-primary/80`}>
                      <Check className="size-3.5" />
                      Mark actioned
                    </button>
                  </form>
                  <form action={resolveFlag}>
                    <input type="hidden" name="flag_id" value={flag.id} />
                    <input type="hidden" name="resolution" value="dismissed" />
                    <button type="submit" className={`${btn} border border-border/70 text-muted-foreground hover:text-foreground`}>
                      <X className="size-3.5" />
                      Dismiss
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
