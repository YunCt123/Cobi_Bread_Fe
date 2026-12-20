import { Suspense } from 'react';
import { AdminDashboardView } from '@/components/admin/AdminDashboardView';

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={null}>
      <AdminDashboardView />
    </Suspense>
  );
}
