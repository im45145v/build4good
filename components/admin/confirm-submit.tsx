'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

/**
 * Submit button for a destructive admin action. Click validates the surrounding form, then asks for confirmation
 * in a dialog; confirming submits that same form (so the server action and its fields are unchanged).
 * `onlyWhen` limits the confirmation to some values of a field (e.g. a sanction of kind mute/suspend, not a warning).
 */
export default function ConfirmSubmit({
  label,
  icon,
  title,
  description,
  confirmLabel,
  className,
  triggerClassName,
  onlyWhen,
}: {
  label: string;
  icon?: React.ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  className?: string;
  triggerClassName?: string;
  onlyWhen?: { field: string; notEqual: string };
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  function onTrigger() {
    const form = ref.current?.closest('form');
    if (!form) return;
    if (!form.reportValidity()) return;
    if (onlyWhen) {
      const v = new FormData(form).get(onlyWhen.field);
      if (v === onlyWhen.notEqual) {
        form.requestSubmit();
        return;
      }
    }
    setOpen(true);
  }

  return (
    <>
      <button ref={ref} type="button" onClick={onTrigger} className={triggerClassName ?? className}>
        {icon}
        {label}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={description}
        tone="danger"
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" onClick={() => setTimeout(() => setOpen(false), 0)}>
              {confirmLabel ?? label}
            </Button>
          </>
        }
      />
    </>
  );
}
