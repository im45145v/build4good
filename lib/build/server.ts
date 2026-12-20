import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { UUID_PATTERN } from '@/lib/actions/errors';

export type { ActionState } from '@/lib/build/server-types';

export type Db = Awaited<ReturnType<typeof createClient>>;

export async function requireUser(nextPath = '/needs') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return { supabase, user };
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_PATTERN.test(v);
}

export function str(fd: FormData, key: string, max = 4000): string {
  return String(fd.get(key) ?? '').trim().slice(0, max);
}

export function int(fd: FormData, key: string, min: number, max: number): number | null {
  const raw = str(fd, key, 8);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function strs(fd: FormData, key: string, limit = 20): string[] {
  return [...new Set(fd.getAll(key).map((v) => String(v).trim()).filter(Boolean))].slice(0, limit);
}

export function isDate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime());
}

/** Revalidate the idea page and the global board after any change. */
export async function revalidateProject(supabase: Db, projectId: string) {
  const { data } = await supabase.from('projects').select('slug').eq('id', projectId).maybeSingle();
  if (data?.slug) revalidatePath(`/projects/${data.slug}`);
  revalidatePath('/needs');
}
