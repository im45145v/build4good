'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@/components/ui/dialog';

/**
 * Thin wrapper over the design-system Dialog: bottom sheet on phones, centred dialog above.
 * Children mount only while open so form state resets between openings.
 */
export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      className="max-sm:mb-0 max-sm:mt-auto max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-2xl sm:w-[min(92vw,36rem)]"
    >
      {open ? children : null}
    </Dialog>
  );
}
