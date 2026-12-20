// A member's current participation restriction (mute / suspension), read from
// `user_sanctions` (owners may read their own rows, see migration 0005 RLS).
// Pure formatting helpers live here too so client components can reuse them.
import type { SupabaseClient } from '@supabase/supabase-js';

export type Restriction = { kind: 'mute' | 'suspend'; endsAt: string | null };

export async function getActiveRestriction(
  supabase: SupabaseClient,
  userId: string | null | undefined
): Promise<Restriction | null> {
  if (!userId) return null;
  const nowIso = new Date().toISOString();
  const { data } = await supabase
    .from('user_sanctions')
    .select('kind, ends_at')
    .eq('user_id', userId)
    .in('kind', ['mute', 'suspend'])
    .is('revoked_at', null)
    .lte('starts_at', nowIso)
    .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
    .order('ends_at', { ascending: false, nullsFirst: true })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return { kind: data.kind as Restriction['kind'], endsAt: (data.ends_at as string | null) ?? null };
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function restrictionTitle(r: Restriction): string {
  const noun = r.kind === 'suspend' ? 'suspended' : 'muted';
  return r.endsAt ? `Your account is ${noun} until ${dateLabel(r.endsAt)}` : `Your account is ${noun}`;
}

export const RESTRICTION_BODY =
  'You can still read and follow ideas, but you cannot post, reply or react until this ends. If you think this is a mistake, contact a moderator.';

export const RESTRICTED_ACTION_MESSAGE =
  'Your account is muted for now. You can still read and follow ideas, but you cannot post or react until it ends.';
