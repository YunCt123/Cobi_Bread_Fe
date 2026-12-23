import { Suspense } from 'react';
import { AdminUsersView } from '@/components/admin/AdminUsersView';

export default function AdminUsersPage() {
  return (
    <Suspense fallback={null}>
      <AdminUsersView />
    </Suspense>
  );
}
