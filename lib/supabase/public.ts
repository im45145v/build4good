import { createClient } from '@supabase/supabase-js';

// Cookie-less anonymous client for public, cacheable reads (feed, sitemap,
// OG images). Row level security still applies as the `anon` role.
export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
