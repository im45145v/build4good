import type { Metadata } from 'next';
import Link from 'next/link';
import { Eye } from 'lucide-react';
import { moderateItem } from '@/lib/actions/moderation';
import { requireAdminPage } from '../guard';

export const metadata: Metadata = { title: 'Hidden content — build4good' };

type HiddenProject = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  hidden_at: string;
  hidden_reason: string | null;
};
type HiddenComment = {
  id: string;
  body: string;
  hidden_at: string;
  hidden_reason: string | null;
  project: { slug: string; title: string } | null;
};

function UnhideForm({ type, id }: { type: 'project' | 'comment'; id: string }) {
  return (
    <form action={moderateItem}>
      <input type="hidden" name="item_type" value={type} />
      <input type="hidden" name="item_id" value={id} />
      <input type="hidden" name="hide" value="false" />
      <input type="hidden" name="reason" value="" />
      <button
        type="submit"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/80"
      >
        <Eye className="size-3.5" />
        Unhide
      </button>
    </form>
  );
}

export default async function AdminHiddenPage() {
  const { supabase } = await requireAdminPage('/admin/hidden');

  const [pRes, cRes] = await Promise.all([
    supabase
      .from('projects')
      .select('id, slug, title, summary, hidden_at, hidden_reason')
      .not('hidden_at', 'is', null)
      .order('hidden_at', { ascending: false }),
    supabase
      .from('comments')
      .select('id, body, hidden_at, hidden_reason, project:projects(slug, title)')
      .not('hidden_at', 'is', null)
      .order('hidden_at', { ascending: false }),
  ]);

  const projects = (pRes.data ?? []) as unknown as HiddenProject[];
  const comments = (cRes.data ?? []) as unknown as HiddenComment[];
  const migrationMissing = Boolean(pRes.error || cRes.error);

  return (
    <div className="py-8">
      <header className="mb-6">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Hidden content</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hidden items are invisible to everyone except admins.
        </p>
      </header>

      {migrationMissing && (
        <p className="mb-6 rounded-xl border border-border/70 bg-muted/50 p-4 text-sm text-muted-foreground">
          Moderation columns are not available yet. Apply the latest database migration.
        </p>
      )}

      <section aria-labelledby="hidden-projects" className="mb-10">
        <h2 id="hidden-projects" className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Projects ({projects.length})
        </h2>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hidden projects.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {projects.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/projects/${p.slug}`} className="font-medium hover:text-primary">
                    {p.title}
                  </Link>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{p.summary}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reason: {p.hidden_reason || 'none given'}
                  </p>
                </div>
                <UnhideForm type="project" id={p.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="hidden-comments">
        <h2 id="hidden-comments" className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Comments ({comments.length})
        </h2>
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hidden comments.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {comments.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-3 whitespace-pre-line text-sm">{c.body}</p>
                  {c.project && (
                    <Link href={`/projects/${c.project.slug}`} className="text-xs text-primary hover:underline">
                      on {c.project.title}
                    </Link>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reason: {c.hidden_reason || 'none given'}
                  </p>
                </div>
                <UnhideForm type="comment" id={c.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
