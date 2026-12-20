import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { safeNext } from '@/lib/safe-next';

// Everything is public unless listed here. Pages also guard themselves
// (/admin checks is_admin, /me redirects), this is the first line of defence.
const PROTECTED_PREFIXES = ['/me', '/admin'];

function isPublic(pathname: string) {
  return !PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // NOTE: always call getUser() — even for public paths. Server Components
  // cannot write cookies, so this proxy is the only place an expired access
  // token is refreshed (and the rotated refresh token persisted). Skipping it
  // for "pure public" GETs would leave stale sessions that fail intermittently.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const searchParams = request.nextUrl.searchParams;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = safeNext(searchParams.get('next'));
    url.search = '';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}