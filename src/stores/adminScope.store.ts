import { create } from 'zustand';

const STORAGE_KEY = 'cobi_admin_branch_scope';

/**
 * Admin routes whose datasets are HQ-wide (not scoped to a single retail branch).
 */
export const ADMIN_GLOBAL_ROUTES = [
  '/admin/products',
  '/admin/categories',
  '/admin/branches',
  '/admin/b2b-rfq',
] as const;

export function isAdminGlobalRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return ADMIN_GLOBAL_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function readInitialBranchScope(): string {
  if (typeof window === 'undefined') return 'ALL';
  try {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : 'ALL';
  } catch {
    return 'ALL';
  }
}

interface AdminScopeState {
  selectedBranchId: string;
  setSelectedBranchId: (branchId: string) => void;
  resetBranchScope: () => void;
}

export const useAdminScopeStore = create<AdminScopeState>((set) => ({
  selectedBranchId: readInitialBranchScope(),
  setSelectedBranchId: (branchId) => {
    const normalized = !branchId || branchId === 'all' ? 'ALL' : branchId;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, normalized);
      } catch {
        /* ignore storage restrictions */
      }
    }
    set({ selectedBranchId: normalized });
  },
  resetBranchScope: () => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(STORAGE_KEY, 'ALL');
      } catch {
        /* ignore storage restrictions */
      }
    }
    set({ selectedBranchId: 'ALL' });
  },
}));
