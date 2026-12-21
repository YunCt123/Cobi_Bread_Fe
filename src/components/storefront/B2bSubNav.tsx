'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/i18n';
import { GlobalLoadingOverlay } from '@/components/common/GlobalLoadingOverlay';

export function B2bSubNav() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const items = [
    {
      href: '/b2b',
      label: t.b2bRfq.navQuote,
      active: pathname === '/b2b',
    },
    {
      href: '/b2b/catalog',
      label: t.b2bRfq.navCatalog,
      active: pathname?.startsWith('/b2b/catalog'),
    },
    {
      href: '/b2b/requests',
      label: t.b2bRfq.navRequests,
      active: pathname?.startsWith('/b2b/requests'),
    },
  ];

  return (
    <div className="bg-white/95 backdrop-blur-md border-b border-[#EFE4D8] sticky top-[56px] sm:top-[64px] z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-stone-500 truncate">
          {t.b2bRfq.subNavEyebrow}
        </span>

        <nav
          aria-label="B2B Navigation"
          className="grid grid-cols-3 sm:flex sm:flex-wrap sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center justify-center min-h-[36px] px-3 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-medium text-center leading-tight border transition-colors min-w-0 ${
                item.active
                  ? 'bg-orange-50 text-[#C2410C] border-orange-200 font-semibold'
                  : 'bg-[#F8F7F4] text-stone-600 border-stone-200/70 hover:border-orange-200/70 hover:text-[#231812]'
              }`}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
      <GlobalLoadingOverlay />
    </div>
  );
}

export default B2bSubNav;
