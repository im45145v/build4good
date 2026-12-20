import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';

function siteOrigin(request: NextRequest) {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      // fall through to the request origin
    }
  }
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  // Only the types our own magic links use; anything else is rejected before it reaches Supabase (SEC-20).
  const rawType = params.get('type');
  const type = (['magiclink', 'email', 'signup'] as const).find((t) => t === rawType) as EmailOtpType | undefined;
  const next = safeNext(params.get('next'));
  const origin = siteOrigin(request);

  const fail = (reason: string) => {
    const url = new URL('/login', origin);
    url.searchParams.set('error', reason);
    if (next !== '/') url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  };

  // Provider-side failure (e.g. user denied GitHub access).
  if (params.get('error')) return fail('oauth');

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail('exchange');
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) return fail('link');
  } else {
    return fail('missing');
  }

  // `next` is a validated relative path, so the origin can't be overridden.
  return NextResponse.redirect(new URL(next, origin));
}
