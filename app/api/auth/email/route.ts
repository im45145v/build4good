import { NextResponse } from 'next/server';
import { safeNext } from '@/lib/safe-next';
import { sendMagicLink } from '@/lib/send-magic-link';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = body?.email;

  if (typeof email !== 'string' || !email) {
    return NextResponse.json({ error: 'email is required' }, { status: 400 });
  }

  try {
    await sendMagicLink(email, safeNext(body?.next));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 }
    );
  }
}