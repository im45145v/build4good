import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import AdminTabs from '@/components/admin/admin-tabs';

export const metadata: Metadata = {
  title: 'Admin — build4good',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-4xl px-6 pt-10 pb-16">
      <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
        <ShieldCheck className="size-3.5" />
        Moderation
      </p>
      <div className="mt-4">
        <AdminTabs />
      </div>
      {children}
    </main>
  );
}
