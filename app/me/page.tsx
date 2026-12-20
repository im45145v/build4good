import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';
import SignOutButton from '@/components/sign-out-button';

export const metadata: Metadata = {
  title: 'My ideas — build4good',
  robots: { index: false },
};

export default async function MePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/me');

  const [profileRes, ideasRes, upvotesRes, tagsRes] = await Promise.all([
    supabase.from('users').select('name, github_username').eq('id', user.id).maybeSingle(),
    supabase
      .from('projects')
      .select('slug, title, status, upvote_count, created_at')
      .eq('proposer_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('upvotes')
      .select('created_at, project:projects(slug, title, status)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('tag_requests')
      .select('id, label, created_at')
      .eq('user_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
  ]);

  const profile = profileRes.data;
  const ideas = ideasRes.data ?? [];
  const upvotes = (upvotesRes.data ?? []) as unknown as {
    created_at: string;
    project: { slug: string; title: string; status: string } | null;
  }[];
  const tagRequests = tagsRes.data ?? [];
  const profileHref = profile?.github_username ? `/u/${profile.github_username}` : null;

  const row =
    'flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/50 p-4 text-sm';

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            {profile?.name ? `Hi, ${profile.name}` : 'My ideas'}
          </h1>
          {profileHref && (
            <Link href={profileHref} className="mt-1 inline-block text-sm text-primary hover:underline">
              View public profile
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/projects/new"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          >
            <Plus className="size-4" />
            Post an idea
          </Link>
          <SignOutButton className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/70 px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" />
        </div>
      </header>

      <section aria-labelledby="my-ideas" className="mt-10">
        <h2 id="my-ideas" className="mb-3 font-heading text-lg font-semibold">
          Ideas I posted ({ideas.length})
        </h2>
        {ideas.length === 0 ? (
          <p className="text-sm text-muted-foreground">You have not posted an idea yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {ideas.map((p) => (
              <li key={p.slug} className={row}>
                <Link href={`/projects/${p.slug}`} className="font-medium hover:text-primary">
                  {p.title}
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {STATUS_LABELS[p.status as ProjectStatus] ?? p.status} · ▲ {p.upvote_count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="my-upvotes" className="mt-10">
        <h2 id="my-upvotes" className="mb-3 font-heading text-lg font-semibold">
          Ideas I upvoted ({upvotes.length})
        </h2>
        {upvotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing yet. <Link href="/" className="text-primary hover:underline">Browse the directory</Link>.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {upvotes
              .filter((u) => u.project)
              .map((u) => (
                <li key={u.project!.slug} className={row}>
                  <Link href={`/projects/${u.project!.slug}`} className="font-medium hover:text-primary">
                    {u.project!.title}
                  </Link>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {STATUS_LABELS[u.project!.status as ProjectStatus] ?? u.project!.status}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="my-tags" className="mt-10">
        <h2 id="my-tags" className="mb-3 font-heading text-lg font-semibold">
          Open tag requests ({tagRequests.length})
        </h2>
        {tagRequests.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pending tag requests.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {tagRequests.map((t) => (
              <li key={t.id} className="rounded-full border border-border/70 px-3 py-1 text-sm">
                {t.label}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
