'use server';

import { moderateItem, resolveFlag, resolveItemFlags } from '@/lib/actions/moderation';

// Hide the flagged item, then close every open flag on it as "actioned".
export async function hideAndResolve(formData: FormData): Promise<void> {
  const hide = new FormData();
  hide.set('item_type', String(formData.get('item_type') ?? ''));
  hide.set('item_id', String(formData.get('item_id') ?? ''));
  hide.set('hide', 'true');
  hide.set('reason', String(formData.get('reason') ?? '').trim());
  await moderateItem(hide);

  const flagId = String(formData.get('flag_id') ?? '');
  if (flagId) {
    const resolve = new FormData();
    resolve.set('flag_id', flagId);
    resolve.set('resolution', 'actioned');
    await resolveFlag(resolve);
  } else {
    const resolve = new FormData();
    resolve.set('item_type', String(formData.get('item_type') ?? ''));
    resolve.set('item_id', String(formData.get('item_id') ?? ''));
    resolve.set('resolution', 'actioned');
    await resolveItemFlags(resolve);
  }
}
