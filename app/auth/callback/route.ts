import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safe-next';
import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const next = safeNext(requestUrl.searchParams.get('next'));

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(`${siteUrl}/login`);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (error) return NextResponse.redirect(`${siteUrl}/login`);
  }

  return NextResponse.redirect(`${siteUrl}${next}`);
}