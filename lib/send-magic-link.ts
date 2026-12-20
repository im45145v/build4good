import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';
import { safeNext } from '@/lib/safe-next';

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Strip anything that looks like an email address before text reaches the logs. */
export function redactEmails(text: string): string {
  return text.replace(/[^\s@<>"'`,;]+@[^\s@<>"'`,;]+/g, '[email]');
}

export type MagicLinkTransport = 'resend' | 'console';

/**
 * Decide how a link may be delivered. Fails closed: a sign-in link is an account-takeover credential, so it is
 * only ever printed when NODE_ENV !== 'production' AND SMTP_MODE === 'console' (explicit local-dev opt-in).
 * Workers Logs are enabled in wrangler.jsonc, so a mis-set variable must never put links into them.
 */
export function resolveTransport(env: Record<string, string | undefined> = process.env): MagicLinkTransport {
  if (env.SMTP_MODE === 'resend') {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      throw new Error('SMTP_MODE=resend requires RESEND_API_KEY and EMAIL_FROM');
    }
    return 'resend';
  }
  if (env.NODE_ENV !== 'production' && env.SMTP_MODE === 'console') return 'console';
  throw new Error(
    'No mail transport: set SMTP_MODE=resend (production) or SMTP_MODE=console (local development only, never in production).'
  );
}

// Server-only: uses the service-role key. Never import from client components.
// (`server-only` package is not installed; Next also forbids non-NEXT_PUBLIC
// env access in the browser, so the key is undefined client-side.)
export async function sendMagicLink(email: string, next?: string) {
  const nextPath = safeNext(next);
  // Resolve the transport first so a misconfigured deployment never creates users or mints links it cannot deliver.
  const transport = resolveTransport();

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  const generate = () =>
    admin.auth.admin.generateLink({ type: 'magiclink', email });

  let { data, error } = await generate();

  if (error) {
    const created = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (created.error) throw new Error(redactEmails(created.error.message));

    ({ data, error } = await generate());
  }

  if (error) throw new Error(redactEmails(error.message));

  const properties = data.properties;
  const hashedToken = properties?.hashed_token;
  const type = properties?.verification_type ?? 'magiclink';

  if (!hashedToken) throw new Error('Could not generate a magic link.');

  const link = `${(process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')}/auth/callback?token_hash=${encodeURIComponent(
    hashedToken
  )}&type=${encodeURIComponent(type)}&next=${encodeURIComponent(nextPath)}`;

  if (transport === 'resend') {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error: sendError } = await resend.emails.send({
      from: process.env.EMAIL_FROM!,
      to: email,
      subject: 'Sign in to build4good',
      html: `<p>Click the link below to sign in to build4good:</p><p><a href="${escapeHtml(link)}">Sign in</a></p>`,
    });
    if (sendError) throw new Error(redactEmails(sendError.message));
  } else {
    // local development only (resolveTransport guarantees NODE_ENV !== 'production' and SMTP_MODE === 'console')
    console.log(`\n[build4good] Magic link for ${email}\n${link}\n`);
  }
}