import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUp, Lightbulb, MessageSquare, Wrench } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { GitHubIcon } from '@/components/icons';
import { STATUS_LABELS, type ProjectStatus } from '@/lib/constants';

type Params = Promise<{ username: string }>;

type Profile = {
  id: string;
  name: string | null;
  github_username: string | null;
  avatar_url: string | null;
  created_at: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = 'id, name, github_username, avatar_url, created_at';

async function loadProfile(username: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('users')
    .select(COLS)
    .ilike('github_username', username.replace(/[%_\\]/g, ''))
    .limit(1)
    .maybeSingle();
  if (data) return data as Profile;
  if (UUID.test(username)) {
    const { data: byId } = await supabase
      .from('users')
      .select(COLS)
      .eq('id', username)
      .maybeSingle();
    return (byId as Profile | null) ?? null;
  }
  return null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { username } = await params;
  const profile = await loadProfile(decodeURIComponent(username));
  if (!profile) return { title: 'Profile not found — build4good' };
  const name = profile.name ?? profile.github_username ?? 'Contributor';
  return {
    title: `${name} — build4good`,
    description: `${name}'s ideas and contributions on build4good.`,
  };
}

export default async function ProfilePage({ params }: { params: Params }) {
  const { username } = await params;
  const profile = await loadProfile(decodeURIComponent(username));
  if (!profile) notFound();

  const supabase = await createClient();
  const [ideasRes, rolesRes, commentsRes] = await Promise.all([
    supabase
      .from('projects')
      .select('slug, title, summary, status, upvote_count, created_at')
      .eq('proposer_id', profile.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('project_roles')
      .select('role, project:projects(slug, title, status)')
      .eq('user_id', profile.id),
    supabase
      .from('comments')
      .select('id, body, created_at, project:projects(slug, title)')
      .eq('user_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const ideas = (ideasRes.data ?? []) as {
    slug: string;
    title: string;
    summary: string;
    status: string;
    upvote_count: number;
  }[];
  const roles = (rolesRes.data ?? []) as unknown as {
    role: string;
    project: { slug: string; title: string; status: string } | null;
  }[];
  const comments = (commentsRes.data ?? []) as unknown as {
    id: string;
    body: string;
    created_at: string;
    project: { slug: string; title: string } | null;
  }[];

  const received = ideas.reduce((sum, p) => sum + p.upvote_count, 0);
  const name = profile.name ?? profile.github_username ?? 'Anonymous contributor';

  const stats = [
    { label: 'Ideas proposed', value: ideas.length, Icon: Lightbulb },
    { label: 'Upvotes received', value: received, Icon: ArrowUp },
    { label: 'Projects maintained', value: roles.filter((r) => r.role === 'maintainer').length, Icon: Wrench },
  ];

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <header className="flex flex-wrap items-center gap-5">
        {profile.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.avatar_url}
            alt={`${name}'s avatar`}
            width={80}
            height={80}
            className="size-20 rounded-full border border-border/70 object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-20 items-center justify-center rounded-full bg-primary/15 font-heading text-3xl text-primary"
          >
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{name}</h1>
          {profile.github_username && (
            <a
              href={`https://github.com/${encodeURIComponent(profile.github_username)}`}
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <GitHubIcon className="size-4" />@{profile.github_username}
            </a>
          )}
        </div>
      </header>

      <dl className="mt-8 grid grid-cols-3 gap-3">
        {stats.map(({ label, value, Icon }) => (
          <div key={label} className="rounded-2xl border border-border/70 bg-card/50 p-4">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5 text-primary" />
              {label}
            </dt>
            <dd className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="ideas" className="mt-10">
        <h2 id="ideas" className="mb-3 font-heading text-lg font-semibold">Ideas proposed</h2>
        {ideas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No ideas yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ideas.map((p) => (
              <li key={p.slug} className="rounded-xl border border-border/70 bg-card/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/projects/${p.slug}`} className="font-medium hover:text-primary">
                    {p.title}
                  </Link>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {STATUS_LABELS[p.status as ProjectStatus] ?? p.status} · ▲ {p.upvote_count}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {roles.length > 0 && (
        <section aria-labelledby="maintains" className="mt-10">
          <h2 id="maintains" className="mb-3 font-heading text-lg font-semibold">Projects</h2>
          <ul className="flex flex-wrap gap-2">
            {roles
              .filter((r) => r.project)
              .map((r) => (
                <li key={`${r.project!.slug}-${r.role}`}>
                  <Link
                    href={`/projects/${r.project!.slug}`}
                    className="inline-flex items-center gap-2 rounded-full border border-border/70 px-3 py-1 text-sm hover:border-primary/40"
                  >
                    {r.project!.title}
                    <span className="text-xs text-muted-foreground">
                      {r.role === 'maintainer' ? 'maintainer' : 'fact editor'}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="comments" className="mt-10">
        <h2 id="comments" className="mb-3 flex items-center gap-2 font-heading text-lg font-semibold">
          <MessageSquare aria-hidden="true" className="size-4" />
          Recent comments
        </h2>
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {comments.map((c) => (
              <li key={c.id} className="rounded-xl border border-border/70 bg-card/50 p-4 text-sm">
                <p className="line-clamp-3 whitespace-pre-line">{c.body}</p>
                {c.project && (
                  <Link href={`/projects/${c.project.slug}`} className="mt-1 inline-block text-xs text-primary hover:underline">
                    on {c.project.title}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
