'use client';

import { RoleGuard } from '@/components/auth/RoleGuard';
import { PortalShell } from '@/components/layout/PortalShell';

export default function StaffPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard allowedRoles={['STAFF']}>
      <PortalShell roleMode="STAFF">{children}</PortalShell>
    </RoleGuard>
  );
}
