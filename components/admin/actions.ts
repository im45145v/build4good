'use server';

import { moderateItem, resolveFlag } from '@/lib/actions/moderation';

// Hide the flagged item, then close the flag as "actioned".
export async function hideAndResolve(formData: FormData): Promise<void> {
  const hide = new FormData();
  hide.set('item_type', String(formData.get('item_type') ?? ''));
  hide.set('item_id', String(formData.get('item_id') ?? ''));
  hide.set('hide', 'true');
  hide.set('reason', String(formData.get('reason') ?? '').trim());
  await moderateItem(hide);

  const resolve = new FormData();
  resolve.set('flag_id', String(formData.get('flag_id') ?? ''));
  resolve.set('resolution', 'actioned');
  await resolveFlag(resolve);
}
