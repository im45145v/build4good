import { createClient } from '@supabase/supabase-js';

// Service-role client. SERVER ONLY: it bypasses RLS. Never import this from a
// client component, and only use it for things clients must not be able to do
// (e.g. reading a project's Discord webhook for system notifications).
export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() must only run on the server');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * The project's Discord webhook, regardless of who is asking. Backed by the
 * SECURITY DEFINER rpc public.project_webhook_internal, which is executable by
 * service_role only (revoked from anon/authenticated). Returns null when no
 * webhook is set or the service-role key is unavailable.
 */
export async function getProjectWebhookInternal(
  projectId: string
): Promise<string | null> {
  try {
    const { data, error } = await createAdminClient().rpc(
      'project_webhook_internal',
      { p_project_id: projectId }
    );
    if (error) {
      console.error('[build4good] webhook lookup failed:', error.message);
      return null;
    }
    return (data as string | null) ?? null;
  } catch (error) {
    console.error('[build4good] webhook lookup skipped:', (error as Error).message);
    return null;
  }
}
