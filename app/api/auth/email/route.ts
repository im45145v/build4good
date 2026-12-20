import { NextResponse } from 'next/server';
import { safeNext } from '@/lib/safe-next';
import { redactEmails, sendMagicLink } from '@/lib/send-magic-link';
import { guardMagicLinkAsync } from '@/lib/magic-link-guard';

// Uniform response: never reveals whether the account exists or whether
// sending failed. Errors are logged server-side only.
const OK = () => NextResponse.json({ ok: true });

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const guard = await guardMagicLinkAsync(
    { email: body.email, website: body.website },
    request.headers
  );

  if (!guard.ok) {
    if (guard.reason === 'honeypot') return OK(); // silently ignore bots
    if (guard.reason === 'rate') {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(guard.retryAfter) } }
      );
    }
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }

  try {
    await sendMagicLink(guard.email, safeNext(body.next));
  } catch (error) {
    console.error('[build4good] magic link failed:', redactEmails((error as Error).message));
  }
  return OK();
}
