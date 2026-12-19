'use client';

import { useMounted } from '@/hooks/useMounted';
import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { QuickSearchModal } from '@/components/storefront/QuickSearchModal';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { 
  MapPin, 
  ChevronDown, 
  LogOut, 
  ShieldCheck, 
  Building2, 
  ShoppingBag, 
  Menu as MenuIcon, 
  X, 
  Search, 
  Phone, 
  FileText, 
  ExternalLink, 
  Layers,
  ClipboardList,
  Store
} from 'lucide-react';
import { RoleBadge } from '@/components/common/RoleBadge';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { useCartStore } from '@/stores/cart.store';
import { categoriesApi } from '@/services';
import { Category } from '@/types';
import { BRAND_ASSETS, getCategoryThumbnail } from '@/data/cobi-content';
import { getLocalizedRegionLabel } from '@/utils/location';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedCategoryName,
} from '@/i18n';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { selectedBranch, openLocationModal } = useBranchStore();
  const { openCart, getTotalItems } = useCartStore();
  const { t, locale, setLocale } = useTranslation();

  const mounted = useMounted();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const megaMenuRef = useRef<HTMLDivElement | null>(null);
  const megaMenuCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearMegaMenuTimer = () => {
    if (megaMenuCloseTimerRef.current) {
      clearTimeout(megaMenuCloseTimerRef.current);
      megaMenuCloseTimerRef.current = null;
    }
  };

  const handleOpenMegaMenu = () => {
    clearMegaMenuTimer();
    setIsMegaMenuOpen(true);
  };

  const handleScheduleCloseMegaMenu = () => {
    clearMegaMenuTimer();
    megaMenuCloseTimerRef.current = setTimeout(() => {
      setIsMegaMenuOpen(false);
      megaMenuCloseTimerRef.current = null;
    }, 150);
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (megaMenuRef.current && !megaMenuRef.current.contains(event.target as Node)) {
        clearMegaMenuTimer();
        setIsMegaMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearMegaMenuTimer();
        setIsMegaMenuOpen(false);
      }
    };

    if (isMegaMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMegaMenuOpen]);

  useEffect(() => {
    return () => {
      clearMegaMenuTimer();
    };
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isMobileMenuOpen]);

  // Fetch categories
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories', locale],
    queryFn: () => categoriesApi.getAll(locale),
  });

  useRealtimeEvent(REALTIME_EVENTS.CATEGORY_UPDATED, () => {
    queryClient.invalidateQueries({ queryKey: ['categories'] });
  });

  useRealtimeEvent(REALTIME_EVENTS.BRANCH_UPDATED, () => {
    queryClient.invalidateQueries({ queryKey: ['branches'] });
    queryClient.invalidateQueries({ queryKey: ['branches-geo'] });
    queryClient.invalidateQueries({ queryKey: ['branch-regions'] });
  });

  const handleLogout = () => {
    logout();
    toast.success(t.accountCenter.logoutSuccessToast);
    router.push('/');
  };

  const totalCartItems = mounted ? getTotalItems() : 0;

  return (
    <>
      {/* ========================================================
          1. TOPBAR MẢNH (Nền Nâu Espresso #231812, Chữ Kem #FAF7F2)
         ======================================================== */}
      <div className="bg-[#231812] text-[#FAF7F2] text-xs py-2 px-3 sm:px-4 border-b border-stone-800 z-40 relative">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
          
          {/* Left: Customer Service Hotline */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2 gap-y-0.5 text-stone-300 text-[11px] sm:text-xs">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Phone className="w-3.5 h-3.5 text-[#F37021] shrink-0" />
              <span className="font-medium hidden sm:inline">{t.common.hotlineCS}</span>
            </span>
            <a href="tel:0909459387" className="hover:text-white transition-colors whitespace-nowrap py-0.5">
              (HCM) <strong className="text-white">0909 459 387</strong>
            </a>
            <span className="text-stone-600">|</span>
            <a href="tel:0982219841" className="hover:text-white transition-colors whitespace-nowrap py-0.5">
              (HN) <strong className="text-white">0982 219 841</strong>
            </a>
          </div>

          {/* Right: E-Catalogue, Cobi Mall, Language Toggle, Branch Selector */}
          <div className="w-full md:w-auto flex items-center justify-between md:justify-end gap-2 sm:gap-3 text-[11px] sm:text-xs min-w-0">
            
            {/* E-Catalogue */}
            <a
              href={BRAND_ASSETS.flipbookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:flex items-center gap-1 text-stone-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[#F37021]" />
              <span>{t.common.eCatalogue}</span>
            </a>

            {/* Cobi Mall */}
            <a
              href="https://cobimall.vn"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1 text-stone-300 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>{t.common.cobiMall}</span>
              <ExternalLink className="w-3 h-3 text-stone-500" />
            </a>

            <span className="hidden sm:inline text-stone-700">|</span>

            {/* Language Selector VI | EN */}
            <div
              className="inline-flex items-center bg-stone-900 rounded-lg p-0.5 border border-stone-800 shrink-0"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLocale('vi')}
                aria-pressed={locale === 'vi'}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  locale === 'vi'
                    ? 'bg-[#F37021] text-white shadow-2xs'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  locale === 'en'
                    ? 'bg-[#F37021] text-white shadow-2xs'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <span className="hidden sm:inline text-stone-700">|</span>

            {/* Interactive Region & Branch Picker */}
            <button
              type="button"
              onClick={openLocationModal}
              className="flex-1 md:flex-initial min-w-0 min-h-[36px] flex items-center justify-between md:justify-start gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-stone-700/80 text-amber-200 text-[11px] font-semibold transition-all cursor-pointer max-w-full md:max-w-[230px]"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#F37021] shrink-0" />
                <span className="truncate">
                  {mounted && selectedBranch
                    ? `${
                        getLocalizedRegionLabel(selectedBranch, locale)
                          ? `${getLocalizedRegionLabel(selectedBranch, locale)} • `
                          : ''
                      }${getLocalizedBranchName(selectedBranch, locale)}`
                    : t.location.selectBranchBtn}
                </span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================
          2. MAIN NAVBAR (Sticky, Glassmorphism on scroll)
         ======================================================== */}
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          isScrolled
            ? 'glass-header border-b border-stone-200/80 shadow-md py-2 sm:py-2.5'
            : 'bg-[#FAF7F2] border-b border-stone-200/60 py-2.5 sm:py-3.5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 sm:gap-4 min-w-0">
            
            {/* Left: Official Logo COBI BREAD */}
            <Link href="/" className="flex items-center group shrink-0 min-w-0">
              <img
                src={BRAND_ASSETS.logo}
                alt="COBI BREAD Bakery Cafe"
                className="h-7 sm:h-9 md:h-11 max-w-[136px] sm:max-w-none w-auto object-contain group-hover:scale-[1.03] transition-transform duration-200"
              />
            </Link>

            {/* Center: Desktop Navigation & Mega-menu */}
            <nav className="hidden lg:flex items-center gap-1 font-semibold text-xs sm:text-sm text-[#231812]">
              
              {/* Mega-menu Menu (Danh mục bánh) — zero hover gap via pt-2 bridge + 150ms close delay */}
              <div
                ref={megaMenuRef}
                className="relative"
                onMouseEnter={handleOpenMegaMenu}
                onMouseLeave={handleScheduleCloseMegaMenu}
              >
                <button
                  type="button"
                  aria-expanded={isMegaMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    clearMegaMenuTimer();
                    setIsMegaMenuOpen((prev) => !prev);
                  }}
                  className={`flex items-center gap-1 px-3.5 py-2 rounded-xl transition-all cursor-pointer ${
                    pathname.startsWith('/products') || isMegaMenuOpen
                      ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                      : 'hover:text-[#F37021] hover:bg-stone-100/70'
                  }`}
                >
                  <Layers className="w-4 h-4 text-[#F37021]" />
                  <span>{t.common.menu}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isMegaMenuOpen ? 'rotate-180 text-[#F37021]' : 'text-stone-400'
                    }`}
                  />
                </button>

                {/* Transparent hover bridge (pt-2 instead of mt-1) prevents premature mouseleave */}
                {isMegaMenuOpen && (
                  <div
                    className="absolute left-0 top-full pt-2 z-50"
                    onMouseEnter={handleOpenMegaMenu}
                    onMouseLeave={handleScheduleCloseMegaMenu}
                  >
                    <div className="w-[540px] bg-white rounded-3xl border border-stone-200 shadow-2xl p-5 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-100">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-[#231812] flex items-center gap-1.5">
                            {t.header.megaTitle}
                          </span>
                          <p className="text-[11px] text-stone-500">{t.header.megaSubtitle}</p>
                        </div>
                        <Link
                          href="/products"
                          onClick={() => setIsMegaMenuOpen(false)}
                          className="text-xs text-[#F37021] font-bold hover:underline"
                        >
                          {t.common.viewAll} →
                        </Link>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {categories.map((cat) => {
                          const displayName = getLocalizedCategoryName(cat, locale);
                          return (
                            <Link
                              key={cat.id}
                              href={`/products?categorySlug=${cat.slug}`}
                              onClick={() => setIsMegaMenuOpen(false)}
                              className="p-2 rounded-2xl text-xs font-medium text-stone-700 hover:bg-orange-50/70 hover:text-[#231812] transition-colors flex items-center gap-3 group"
                            >
                              <img
                                src={getCategoryThumbnail(cat.slug, cat.name)}
                                alt={displayName}
                                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-black/5 group-hover:scale-105 transition-transform duration-300 bg-stone-100"
                              />
                              <div className="min-w-0">
                                <span className="block font-semibold text-[#231812] group-hover:text-[#F37021] transition-colors line-clamp-2 leading-snug">
                                  {displayName}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      {/* Bottom Mega-menu Action */}
                      <div className="mt-4 pt-3.5 border-t border-stone-100 bg-orange-50/60 -mx-5 -mb-5 p-4 rounded-b-3xl flex items-center justify-between text-xs">
                        <div>
                          <strong className="text-[#231812] block">{t.header.megaB2bTitle}</strong>
                          <span className="text-[11px] text-stone-500">{t.header.megaB2bSubtitle}</span>
                        </div>
                        <Link
                          href="/b2b"
                          onClick={() => setIsMegaMenuOpen(false)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#231812] text-white font-bold text-xs hover:bg-[#F37021] transition-colors"
                        >
                          {t.header.exploreB2b}
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Navigation links */}
              <Link
                href="/about"
                className={`px-3 py-2 rounded-xl transition-colors ${
                  pathname === '/about'
                    ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                    : 'hover:text-[#F37021] hover:bg-stone-100/70'
                }`}
              >
                {t.common.about}
              </Link>

              <Link
                href="/news"
                className={`px-3 py-2 rounded-xl transition-colors ${
                  pathname.startsWith('/news')
                    ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                    : 'hover:text-[#F37021] hover:bg-stone-100/70'
                }`}
              >
                {t.common.news}
              </Link>

              <Link
                href="/media"
                className={`px-3 py-2 rounded-xl transition-colors ${
                  pathname === '/media'
                    ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                    : 'hover:text-[#F37021] hover:bg-stone-100/70'
                }`}
              >
                {t.common.media}
              </Link>

              <Link
                href="/stores"
                className={`px-3 py-2 rounded-xl transition-colors ${
                  pathname === '/stores'
                    ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                    : 'hover:text-[#F37021] hover:bg-stone-100/70'
                }`}
              >
                {t.common.stores}
              </Link>

              <Link
                href="/certificates"
                className={`px-3 py-2 rounded-xl transition-colors ${
                  pathname === '/certificates'
                    ? 'text-[#F37021] font-bold bg-white shadow-2xs'
                    : 'hover:text-[#F37021] hover:bg-stone-100/70'
                }`}
              >
                {t.common.certificates}
              </Link>
            </nav>

            {/* Right: Quick Search, Orders, Cart, Auth */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              
              {/* Quick Search Button */}
              <button
                type="button"
                onClick={() => setIsSearchOpen(!isSearchOpen)}
                className="w-10 h-10 rounded-xl text-stone-600 hover:text-[#231812] hover:bg-stone-200/50 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title={t.common.searchBtn}
                aria-label={t.common.searchBtn}
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Account Orders Shortcut (visible sm+; inside Mobile Drawer on < sm) */}
              <Link
                href="/account/orders"
                className={`hidden sm:flex w-10 h-10 rounded-xl bg-white border transition-all items-center justify-center shadow-2xs shrink-0 ${
                  pathname === '/account/orders'
                    ? 'border-[#F37021] text-[#F37021]'
                    : 'border-stone-200 text-[#231812] hover:border-[#F37021] hover:text-[#F37021]'
                }`}
                title={t.common.orders}
                aria-label={t.common.orders}
              >
                <ClipboardList className="w-4 h-4" />
              </Link>

              {/* Cart Drawer Trigger */}
              <button
                type="button"
                onClick={openCart}
                className="relative w-10 h-10 rounded-xl bg-white border border-stone-200 hover:border-[#F37021] text-[#231812] hover:text-[#F37021] shadow-2xs transition-all flex items-center justify-center cursor-pointer shrink-0"
                title={t.common.cart}
                aria-label={t.common.cart}
              >
                <ShoppingBag className="w-4 h-4" />
                {totalCartItems > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#F37021] text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                    {totalCartItems}
                  </span>
                )}
              </button>

              {/* Auth / Profile Area (visible sm+; full controls inside Mobile Drawer on < sm) */}
              <div className="hidden sm:flex items-center gap-2">
                {mounted && isAuthenticated && user ? (
                  <>
                    <Link
                      href="/account/profile"
                      title={t.accountCenter.title}
                      className="w-10 h-10 rounded-full bg-[#F37021] text-white font-bold flex items-center justify-center text-xs shrink-0"
                    >
                      {user.fullName.charAt(0).toUpperCase()}
                    </Link>

                    {user.role === 'B2B' && (
                      <Link href="/account/profile" className="hidden md:inline-flex">
                        <RoleBadge role="B2B" compact />
                      </Link>
                    )}

                    {user.role === 'ADMIN' && (
                      <Link
                        href="/admin"
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#231812] text-white hover:bg-black transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#F37021]" />
                        <span className="hidden md:inline">{t.common.admin}</span>
                      </Link>
                    )}

                    {user.role === 'BRANCH_MANAGER' && (
                      <Link
                        href="/manager"
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#231812] text-white hover:bg-black transition-colors"
                      >
                        <Building2 className="w-3.5 h-3.5 text-blue-400" />
                        <span className="hidden md:inline">{t.common.manager}</span>
                      </Link>
                    )}

                    {user.role === 'STAFF' && (
                      <Link
                        href="/staff"
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#231812] text-white hover:bg-black transition-colors"
                      >
                        <Store className="w-3.5 h-3.5 text-teal-400" />
                        <span className="hidden md:inline">{t.roles.staffPortalBtn}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      title={t.common.logout}
                      aria-label={t.common.logout}
                      className="w-10 h-10 rounded-xl text-stone-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer flex items-center justify-center"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                ) : mounted ? (
                  <div className="flex items-center gap-1.5">
                    <Link
                      href="/login"
                      className="inline-flex items-center min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold text-[#231812] hover:text-[#F37021] hover:bg-stone-100 transition-colors whitespace-nowrap"
                    >
                      {t.common.login}
                    </Link>
                    <Link
                      href="/register"
                      className="inline-flex items-center min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-[#F37021] hover:bg-[#D95D14] transition-colors shadow-2xs shadow-[#F37021]/20 whitespace-nowrap"
                    >
                      {t.common.register}
                    </Link>
                  </div>
                ) : (
                  <div className="w-20 h-9 rounded-xl bg-stone-100 animate-pulse" />
                )}
              </div>

              {/* Mobile Menu Button */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label="Toggle navigation menu"
                aria-expanded={isMobileMenuOpen}
                className="lg:hidden w-10 h-10 rounded-xl text-stone-700 hover:bg-stone-100 border border-stone-200/70 bg-white/80 cursor-pointer flex items-center justify-center shrink-0"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Quick Search Modal with Debounced Live Suggestions */}
          <QuickSearchModal open={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
        </div>
      </header>

      {/* Full-Height Touch-Friendly Mobile Slide-Over Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs animate-in fade-in duration-200"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            className="relative z-10 w-[320px] max-w-[88vw] h-full bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3.5 border-b border-stone-200 bg-[#FAF7F2] flex items-center justify-between gap-2 shrink-0">
              <img
                src={BRAND_ASSETS.logo}
                alt="COBI BREAD"
                className="h-8 w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label={t.common.close}
                className="w-10 h-10 rounded-xl text-stone-600 hover:text-[#231812] hover:bg-stone-200/70 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Mobile Auth / Account Card */}
              {mounted && isAuthenticated && user ? (
                <div className="rounded-2xl bg-[#FAF7F2] border border-stone-200 p-3.5 space-y-2.5">
                  <Link
                    href="/account/profile"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center gap-3 min-h-[44px]"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#F37021] text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {user.fullName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-bold text-[#231812] truncate">{user.fullName}</p>
                        {user.role === 'B2B' && <RoleBadge role="B2B" compact />}
                      </div>
                      <p className="text-[11px] text-stone-500 truncate">{user.email}</p>
                    </div>
                  </Link>

                  <div className="flex flex-wrap gap-2 pt-1 border-t border-stone-200/80">
                    {user.role === 'ADMIN' && (
                      <Link
                        href="/admin"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-[#231812] text-white"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#F37021]" />
                        <span>{t.common.admin}</span>
                      </Link>
                    )}

                    {user.role === 'BRANCH_MANAGER' && (
                      <Link
                        href="/manager"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-[#231812] text-white"
                      >
                        <Building2 className="w-4 h-4 text-blue-400" />
                        <span>{t.common.manager}</span>
                      </Link>
                    )}

                    {user.role === 'STAFF' && (
                      <Link
                        href="/staff"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-[#231812] text-white"
                      >
                        <Store className="w-4 h-4 text-teal-400" />
                        <span>{t.roles.staffPortalBtn}</span>
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        handleLogout();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/80 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t.common.logout}</span>
                    </button>
                  </div>
                </div>
              ) : mounted ? (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-bold text-[#231812] bg-[#FAF7F2] border border-stone-200 hover:border-[#F37021]"
                  >
                    {t.common.login}
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-bold text-white bg-[#F37021] hover:bg-[#D95D14]"
                  >
                    {t.common.register}
                  </Link>
                </div>
              ) : null}

              {/* Branch Selector Shortcut */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  openLocationModal();
                }}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FAF7F2] border border-orange-200/80 text-xs font-bold text-[#231812] cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-[#F37021] shrink-0" />
                  <span className="truncate">
                    {mounted && selectedBranch
                      ? getLocalizedBranchName(selectedBranch, locale)
                      : t.location.selectBranchBtn}
                  </span>
                </span>
                <span className="text-[11px] text-[#F37021] shrink-0">
                  {t.location.changeBranchBtn}
                </span>
              </button>

              {/* Navigation Links */}
              <nav aria-label="Mobile links" className="space-y-1 text-sm font-bold text-[#231812]">
                <Link
                  href="/products"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.mobileMenuCatalog}
                </Link>
                <Link
                  href="/about"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.common.about}
                </Link>
                <Link
                  href="/news"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.mobileNews}
                </Link>
                <Link
                  href="/media"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.mobileMedia}
                </Link>
                <Link
                  href="/stores"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.mobileStores}
                </Link>
                <Link
                  href="/certificates"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.mobileCertificates}
                </Link>
                <Link
                  href="/account/orders"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl hover:bg-orange-50"
                >
                  {t.header.myOrders}
                </Link>
                <Link
                  href="/b2b"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3.5 py-2.5 rounded-xl text-blue-800 bg-blue-50/70"
                >
                  {t.header.mobileB2b}
                </Link>
                <a
                  href={BRAND_ASSETS.flipbookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl text-[#F37021] hover:bg-orange-50"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>{t.common.eCatalogue}</span>
                </a>
              </nav>

              {/* Mobile Language Switcher */}
              <div className="pt-3 border-t border-stone-100 space-y-2">
                <span className="text-xs text-stone-500 font-semibold block px-1">
                  {t.common.language}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLocale('vi')}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      locale === 'vi'
                        ? 'bg-[#231812] text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    Tiếng Việt (VI)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale('en')}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      locale === 'en'
                        ? 'bg-[#231812] text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    English (EN)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
