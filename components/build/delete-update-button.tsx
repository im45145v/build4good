'use client';

import { Trash2 } from 'lucide-react';
import ActionButton from '@/components/build/action-button';
import { btnGhost } from '@/components/build/ui';
import { deleteUpdate } from '@/lib/actions/build';

export function DeleteUpdateButton({ updateId, projectId }: { updateId: string; projectId: string }) {
  return (
    <ActionButton
      run={() => deleteUpdate(updateId, projectId)}
      confirm="Delete this update? This cannot be undone."
      className={btnGhost}
      ariaLabel="Delete this update"
    >
      <Trash2 aria-hidden className="size-4" />
    </ActionButton>
  );
}
