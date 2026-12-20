import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createClient();
  const { error } = await supabase.from('users').select('id').limit(1);

  const version = process.env.npm_package_version ?? undefined;
  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
    process.env.GIT_COMMIT_SHA?.slice(0, 7);

  // Details of the failure are deliberately not exposed.
  if (error) {
    return Response.json({ ok: false, db: 'down' }, { status: 503 });
  }

  return Response.json({ ok: true, db: 'up', version, commit });
}
