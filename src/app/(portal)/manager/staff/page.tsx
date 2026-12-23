'use client';

import { RoleGuard } from '@/components/auth/RoleGuard';
import { ManagerStaffView } from '@/components/manager/ManagerStaffView';

export default function ManagerStaffPage() {
  return (
    <RoleGuard allowedRoles={['BRANCH_MANAGER']}>
      <ManagerStaffView />
    </RoleGuard>
  );
}
