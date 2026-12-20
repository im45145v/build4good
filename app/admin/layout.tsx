import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import AdminTabs from '@/components/admin/admin-tabs';
import { requireStaffPage } from './guard';

export const metadata: Metadata = {
  title: 'Admin — build4good',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaffPage('/admin/flags');
  return (
    <main className="mx-auto max-w-5xl px-6 pt-10 pb-24">
      <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-primary">
        <ShieldCheck aria-hidden="true" className="size-3.5" />
        {role === 'admin' ? 'Admin' : 'Moderation'}
      </p>
      <div className="mt-4">
        <AdminTabs role={role} />
      </div>
      {children}
    </main>
  );
}
