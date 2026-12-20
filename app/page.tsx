import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RouteSkeleton } from '@/components/ui/route-skeleton';
import { createClient } from '@/lib/supabase/server';
import { CURATED_TAGS } from '@/lib/tags';
import Landing from '@/components/home/landing';
import ForYou from '@/components/home/for-you';
import DirectoryView, { type DirectoryParams } from '@/components/home/directory-view';
import { loadForYou, loadLanding } from '@/lib/home/data';

type SearchParams = Promise<DirectoryParams>;

// `/` is the home feed. Any directory parameter (or ?view=all) opens the directory.
function wantsDirectory(sp: DirectoryParams): boolean {
  return sp.view === 'all' || Boolean(sp.tag || sp.q || sp.status || sp.sort || sp.help || sp.page);
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  if (!wantsDirectory(sp)) {
    const title = 'build4good: a workshop for ideas that help people';
    const description =
      'Post an idea and let lawyers, architects, designers, clinicians and coders weigh in. A team forms, they build it, and it ships.';
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: '/' },
      openGraph: { title, description, type: 'website' },
    };
  }
  const label = sp.tag ? CURATED_TAGS.find((item) => item.slug === sp.tag)?.label ?? sp.tag : null;
  const title = label ? `${label} ideas — build4good` : 'Ideas — build4good';
  const description = label
    ? `Ideas tagged ${label} that are open for people with the right skills to help.`
    : 'Browse ideas, upvote the ones you want to see built, and find the ones that need your angle.';
  return {
    title: { absolute: title },
    description,
    // Filtered/paged directory URLs are not canonical; keep the index clean.
    robots: sp.q || sp.page ? { index: false, follow: true } : undefined,
    openGraph: { title, description, type: 'website' },
  };
}

// Landing / For-you are wrapped in Suspense so the skeleton paints while data loads (`/` never 404s).
// The directory branch is not: its out-of-range-page redirect must be a real 307.
async function HomeFeed() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (user) {
    const data = await loadForYou(db, user.id);
    return <ForYou data={data} />;
  }
  return <Landing data={await loadLanding(db)} />;
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  if (wantsDirectory(sp)) return <DirectoryView sp={sp} />;
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <HomeFeed />
    </Suspense>
  );
}
