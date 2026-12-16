'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Briefcase, ClipboardList, PackageCheck, Send } from 'lucide-react';
import { useTranslation } from '@/i18n';

export function B2bSubNav() {
  const pathname = usePathname();
  const { t } = useTranslation();

  const items = [
    {
      href: '/b2b',
      label: t.b2bRfq.navQuote,
      icon: <Send className="w-4 h-4 shrink-0" />,
      active: pathname === '/b2b',
    },
    {
      href: '/b2b/catalog',
      label: t.b2bRfq.navCatalog,
      icon: <PackageCheck className="w-4 h-4 shrink-0" />,
      active: pathname?.startsWith('/b2b/catalog'),
    },
    {
      href: '/b2b/requests',
      label: t.b2bRfq.navRequests,
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
      active: pathname?.startsWith('/b2b/requests'),
    },
  ];

  return (
    <div className="bg-white/95 backdrop-blur-md border-b border-[#EFE4D8] sticky top-[56px] sm:top-[64px] z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#7A6356] min-w-0">
          <span className="w-7 h-7 rounded-lg bg-orange-50 text-[#F37021] flex items-center justify-center shrink-0">
            <Briefcase className="w-3.5 h-3.5" />
          </span>
          <span className="truncate">{t.b2bRfq.subNavEyebrow}</span>
        </div>

        <nav
          aria-label="B2B Navigation"
          className="grid grid-cols-3 sm:flex sm:flex-wrap sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center justify-center gap-1 sm:gap-2 min-h-[40px] px-2 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-bold text-center leading-tight border transition-all min-w-0 ${
                item.active
                  ? 'bg-[#231812] text-white border-[#231812] shadow-xs'
                  : 'bg-[#FAF7F2] text-[#4A3B32] border-[#EFE4D8] hover:border-[#F37021] hover:text-[#F37021]'
              }`}
            >
              <span className={`hidden xs:inline-flex sm:inline-flex shrink-0 ${item.active ? 'text-[#F37021]' : ''}`}>
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default B2bSubNav;
