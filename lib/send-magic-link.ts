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

// Server-only: uses the service-role key. Never import from client components.
// (`server-only` package is not installed; Next also forbids non-NEXT_PUBLIC
// env access in the browser, so the key is undefined client-side.)
export async function sendMagicLink(email: string, next?: string) {
  const nextPath = safeNext(next);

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
    if (created.error) throw new Error(created.error.message);

    ({ data, error } = await generate());
  }

  if (error) throw new Error(error.message);

  const properties = data.properties;
  const hashedToken = properties?.hashed_token;
  const type = properties?.verification_type ?? 'magiclink';

  if (!hashedToken) throw new Error('Could not generate a magic link.');

  const link = `${(process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')}/auth/callback?token_hash=${encodeURIComponent(
    hashedToken
  )}&type=${encodeURIComponent(type)}&next=${encodeURIComponent(nextPath)}`;

  if (process.env.SMTP_MODE === 'resend') {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error: sendError } = await resend.emails.send({
      from: process.env.EMAIL_FROM!,
      to: email,
      subject: 'Sign in to build4good',
      html: `<p>Click the link below to sign in to build4good:</p><p><a href="${escapeHtml(link)}">Sign in</a></p>`,
    });
    if (sendError) throw new Error(sendError.message);
  } else {
    console.log(`\n[build4good] Magic link for ${email}\n${link}\n`);
  }
}