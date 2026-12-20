import { createClient } from '@/lib/supabase/server';
import { NextResponse, type NextRequest } from 'next/server';

// POST-only (no GET export => 405). Same-origin check as CSRF defense in
// depth on top of SameSite cookies.
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();

  // fetch() callers (e.g. SignOutButton) get JSON; native form posts
  // (sec-fetch-mode: navigate) get a 303 so the browser follows with GET.
  if (request.headers.get('sec-fetch-mode') !== 'navigate') {
    return NextResponse.json({ ok: true });
  }
  return NextResponse.redirect(new URL('/', request.nextUrl.origin), 303);
}
