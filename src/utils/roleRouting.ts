import type { Role } from '@/types/auth';

export const CHANGE_PASSWORD_PATH = '/change-password';

export function getDefaultHomeRouteForRole(
  role: Role,
  mustChangePassword = false
): string {
  if (mustChangePassword) {
    return CHANGE_PASSWORD_PATH;
  }
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'BRANCH_MANAGER':
      return '/manager';
    case 'STAFF':
      return '/staff';
    case 'B2B':
    case 'CUSTOMER':
    default:
      return '/';
  }
}

export function requiresBranchAssignment(role: Role): boolean {
  return role === 'BRANCH_MANAGER' || role === 'STAFF';
}

export function canRoleAccessPath(
  role: Role,
  pathname: string,
  mustChangePassword = false
): { allowed: boolean; redirectTo?: string } {
  const normalizedPath = pathname || '/';

  if (mustChangePassword) {
    if (normalizedPath === CHANGE_PASSWORD_PATH) {
      return { allowed: true };
    }
    return { allowed: false, redirectTo: CHANGE_PASSWORD_PATH };
  }

  if (normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) {
    if (role !== 'ADMIN') {
      return { allowed: false, redirectTo: getDefaultHomeRouteForRole(role) };
    }
    return { allowed: true };
  }

  if (normalizedPath === '/manager' || normalizedPath.startsWith('/manager/')) {
    if (role !== 'BRANCH_MANAGER' && role !== 'ADMIN') {
      return { allowed: false, redirectTo: getDefaultHomeRouteForRole(role) };
    }
    return { allowed: true };
  }

  if (normalizedPath === '/staff' || normalizedPath.startsWith('/staff/')) {
    if (role !== 'STAFF') {
      return { allowed: false, redirectTo: getDefaultHomeRouteForRole(role) };
    }
    return { allowed: true };
  }

  return { allowed: true };
}
