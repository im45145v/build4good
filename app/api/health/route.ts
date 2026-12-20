import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const { error } = await supabase.from('users').select('id').limit(1);

  if (error) {
    return Response.json({ ok: false, db: 'disconnected' }, { status: 500 });
  }

  return Response.json({ ok: true, db: 'connected' });
}