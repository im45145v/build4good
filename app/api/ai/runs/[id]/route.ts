import { createClient } from '@/lib/supabase/server';
import { loadRunView } from '@/lib/ai/status';
import { UUID_PATTERN } from '@/lib/actions/errors';

export const dynamic = 'force-dynamic';

// Polling endpoint for AI runs. RLS decides visibility: only the person who started a run and the
// project's managers/moderators can read it, so a foreign id simply returns 404.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID_PATTERN.test(id)) return Response.json({ error: 'not_found' }, { status: 404 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: 'auth_required' }, { status: 401 });
  const view = await loadRunView(supabase, id);
  if (!view) return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json(view, { headers: { 'cache-control': 'no-store' } });
}
