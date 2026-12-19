'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Briefcase,
  ChevronRight,
  ClipboardList,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  ShoppingBag,
  Store,
  User as UserIcon,
} from 'lucide-react';
import { RoleBadge } from '@/components/common/RoleBadge';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { useMounted } from '@/hooks/useMounted';
import { useTranslation } from '@/hooks/useTranslation';
import { getLocalizedBranchName } from '@/utils/localize';

interface AccountShellProps {
  children: React.ReactNode;
}

export function AccountShell({ children }: AccountShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const mounted = useMounted();
  const { t, locale } = useTranslation();
  const { user, isAuthenticated, isHydrated, logout } = useAuthStore();
  const { selectedBranch } = useBranchStore();

  const ready = mounted && isHydrated;

  useEffect(() => {
    if (!ready) return;
    if (!isAuthenticated || !user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname || '/account/orders')}`);
    }
  }, [ready, isAuthenticated, user, router, pathname]);

  const handleLogout = () => {
    logout();
    toast.success(t.accountCenter.logoutSuccessToast);
    router.push('/login');
  };

  if (!ready || !isAuthenticated || !user) {
    return (
      <div className="min-h-[60vh] bg-[#FAF7F2] flex items-center justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-[#F37021]" />
      </div>
    );
  }

  const navItems = [
    {
      href: '/account/profile',
      label: t.accountCenter.navProfile,
      icon: <UserIcon className="w-4 h-4" />,
    },
    {
      href: '/account/addresses',
      label: t.accountCenter.navAddresses,
      icon: <MapPin className="w-4 h-4" />,
    },
    {
      href: '/account/orders',
      label: t.accountCenter.navOrders,
      icon: <ClipboardList className="w-4 h-4" />,
    },
    {
      href: '/b2b/requests',
      label: t.accountCenter.navB2bRequests,
      icon: <Briefcase className="w-4 h-4" />,
    },
    {
      href: '/change-password',
      label: t.changePassword.title,
      icon: <KeyRound className="w-4 h-4" />,
    },
  ];

  const activeNav = navItems.find((item) => pathname?.startsWith(item.href)) || navItems[2];

  return (
    <div className="min-h-screen bg-[#FAF7F2] py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-[#8A7560]">
          <Link href="/" className="hover:text-[#F37021] transition-colors">
            {t.common.home}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-stone-600">{t.accountCenter.title}</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-[#231812]">{activeNav.label}</span>
        </nav>

        {/* Top Account Hero Card */}
        <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#231812] text-[#FAF7F2] font-display text-xl font-bold flex items-center justify-center shadow-xs shrink-0">
              {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'C'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#F37021]">
                  {t.accountCenter.eyebrow}
                </span>
                <RoleBadge role={user.role} compact />
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#231812] truncate">
                {user.fullName}
              </h1>
              <p className="text-xs text-stone-500 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedBranch && (
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8DFD1] px-3.5 py-2 text-xs flex items-center gap-2">
                <Store className="w-4 h-4 text-[#F37021] shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] text-stone-500 block">
                    {t.accountCenter.servingBranchLabel}
                  </span>
                  <strong className="text-[#231812] truncate block max-w-[180px]">
                    {getLocalizedBranchName(selectedBranch, locale)}
                  </strong>
                </div>
                <Link
                  href="/stores"
                  className="ml-1 text-[11px] font-bold text-[#F37021] hover:underline shrink-0"
                >
                  {t.accountCenter.changeBranchLink}
                </Link>
              </div>
            )}

            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] px-4 py-2.5 text-xs font-bold text-white transition shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t.ordersPage.ctaShop}</span>
            </Link>
          </div>
        </div>

        {/* Mobile Horizontal Tabs */}
        <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const isActive = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold whitespace-nowrap border transition ${
                  isActive
                    ? 'bg-[#231812] text-white border-[#231812] shadow-xs'
                    : 'bg-white text-stone-700 border-[#E8DFD1] hover:border-[#F37021]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold whitespace-nowrap border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.accountCenter.navLogout}</span>
          </button>
        </div>

        {/* Main 12-Col Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 rounded-3xl border border-[#E8DFD1] bg-white p-4 shadow-2xs space-y-1.5 sticky top-28">
            {navItems.map((item) => {
              const isActive = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#231812] text-white shadow-xs'
                      : 'text-stone-700 hover:bg-[#FAF7F2] hover:text-[#F37021]'
                  }`}
                >
                  <span className={isActive ? 'text-[#F37021]' : 'text-stone-400'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <div className="pt-2 mt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 rounded-2xl px-4 py-3 text-xs font-bold text-red-600 hover:bg-red-50 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.accountCenter.navLogout}</span>
              </button>
            </div>
          </aside>

          {/* Content Area */}
          <div className="lg:col-span-9">{children}</div>
        </div>
      </div>
    </div>
  );
}

export default AccountShell;
