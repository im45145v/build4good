'use client';

import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';

export default function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();

  async function signOut() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/');
      router.refresh();
    }
  }

  return (
    <button type="button" onClick={signOut} className={className}>
      <LogOut aria-hidden="true" className="size-3.5" />
      Sign out
    </button>
  );
}
