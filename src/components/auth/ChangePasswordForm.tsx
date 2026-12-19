'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { authApi } from '@/services/authService';
import { useAuthStore } from '@/stores/auth.store';
import { useMounted } from '@/hooks/useMounted';
import { useTranslation } from '@/i18n';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { RoleBadge } from '@/components/common/RoleBadge';
import { getApiErrorMessage } from '@/utils/error';
import { formatDateTime } from '@/utils/format';
import { getDefaultHomeRouteForRole } from '@/utils/roleRouting';

export function ChangePasswordForm() {
  const router = useRouter();
  const mounted = useMounted();
  const { t, locale, setLocale } = useTranslation();
  const { user, accessToken, isHydrated, setAuth, updateUser, logout } = useAuthStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ready = mounted && isHydrated;
  const isMandatory = Boolean(user?.mustChangePassword);

  useEffect(() => {
    if (!ready) return;
    if (!accessToken || !user) {
      router.replace('/login?redirect=/change-password');
    }
  }, [ready, accessToken, user, router]);

  const handleLogout = () => {
    logout();
    toast.success(
      locale === 'en' ? 'Signed out successfully' : 'Đã đăng xuất khỏi tài khoản'
    );
    router.replace('/login');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError(t.changePassword.minLengthError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t.changePassword.mismatchError);
      return;
    }
    if (newPassword === currentPassword) {
      setError(t.changePassword.samePasswordError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
      });

      if (res?.accessToken && res?.user) {
        setAuth(
          {
            ...res.user,
            mustChangePassword: false,
            tempPasswordExpiresAt: null,
          },
          res.accessToken
        );
      } else {
        updateUser({
          mustChangePassword: false,
          tempPasswordExpiresAt: null,
        });
        try {
          const refreshed = await authApi.me();
          updateUser({
            ...refreshed,
            mustChangePassword: false,
            tempPasswordExpiresAt: null,
          });
        } catch {
          // Keep locally cleared flag if /auth/me fails transiently
        }
      }

      toast.success(t.changePassword.successToast);
      const targetRole = res?.user?.role ?? user?.role ?? 'CUSTOMER';
      router.replace(getDefaultHomeRouteForRole(targetRole, false));
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, t.changePassword.errorFallback));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!ready || !accessToken || !user) {
    return (
      <div className="min-h-screen bg-[#18100C] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#F37021]" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#18100C] flex flex-col justify-between selection:bg-[#F37021] selection:text-white">
      {/* Subtle warm ambient backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-[#F37021]/20 blur-[130px]" />
        <div className="absolute -bottom-32 -right-32 h-[460px] w-[460px] rounded-full bg-[#D99B26]/15 blur-[140px]" />
      </div>

      {/* Top Bar */}
      <header className="relative z-20 mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-5 sm:px-8 sm:pt-7">
        {!isMandatory ? (
          <Link
            href={getDefaultHomeRouteForRole(user.role, false)}
            className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs sm:text-sm font-semibold text-white/90 backdrop-blur-md transition-all hover:border-[#F37021]/50 hover:bg-white/15"
          >
            <ArrowLeft className="h-4 w-4 text-[#F37021]" />
            <span>{t.auth.backToHome}</span>
          </Link>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />
            <span>{t.changePassword.mandatoryBadge}</span>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-full border border-white/15 bg-black/30 p-1 backdrop-blur-md"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => setLocale('vi')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                locale === 'vi'
                  ? 'bg-[#F37021] text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                locale === 'en'
                  ? 'bg-[#F37021] text-white shadow-sm'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/15 px-3.5 py-1.5 text-xs font-bold text-red-200 hover:bg-red-500/25 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t.changePassword.logoutBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Centered Form Card */}
      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-8 sm:px-6">
        <div className="relative w-full overflow-hidden rounded-3xl border border-white/20 bg-[#FDFBF7] p-6 sm:p-8 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.6)]">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#F37021] via-[#D99B26] to-[#F37021]" />

          {/* Header */}
          <div className="mb-6 text-center space-y-2">
            <div className="relative h-12 w-32 mx-auto">
              <Image
                src={BRAND_ASSETS.logo}
                alt="Cobi Bread"
                fill
                sizes="128px"
                className="object-contain"
                priority
              />
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-0.5 text-[11px] font-bold text-[#F37021]">
                <KeyRound className="h-3.5 w-3.5" />
                {isMandatory
                  ? t.changePassword.mandatoryBadge
                  : t.changePassword.optionalBadge}
              </span>
              <RoleBadge role={user.role} compact />
            </div>

            <h1 className="font-display text-2xl font-bold text-[#231812]">
              {t.changePassword.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B5A4E] leading-relaxed">
              {isMandatory
                ? t.changePassword.mandatoryDesc
                : t.changePassword.optionalDesc}
            </p>
          </div>

          {/* Account Summary */}
          <div className="mb-5 rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2] px-4 py-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#231812] truncate">{user.fullName}</span>
              <span className="font-mono text-stone-500 truncate">{user.email}</span>
            </div>
            {user.tempPasswordExpiresAt && (
              <p className="text-[11px] text-amber-800 font-semibold flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span>
                  {t.changePassword.tempExpiryPrefix}{' '}
                  {formatDateTime(user.tempPasswordExpiresAt, locale)}
                </span>
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
              >
                {t.changePassword.currentLabel}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E7A6B]" />
                <input
                  id="current-password"
                  type={showCurrent ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={t.changePassword.currentPlaceholder}
                  className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-11 py-3 text-sm text-[#231812] focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label="Toggle current password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8E7A6B] hover:text-[#231812] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
              >
                {t.changePassword.newLabel}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E7A6B]" />
                <input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t.changePassword.newPlaceholder}
                  className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-11 py-3 text-sm text-[#231812] focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label="Toggle new password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8E7A6B] hover:text-[#231812] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
              >
                {t.changePassword.confirmLabel}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8E7A6B]" />
                <input
                  id="confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t.changePassword.confirmPlaceholder}
                  className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-11 py-3 text-sm text-[#231812] focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label="Toggle confirm password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8E7A6B] hover:text-[#231812] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F37021] py-3.5 px-5 text-sm font-bold text-white shadow-lg shadow-[#F37021]/25 transition-all hover:bg-[#D95F16] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t.changePassword.submittingBtn}</span>
                </>
              ) : (
                <>
                  <span>{t.changePassword.submitBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      <footer className="relative z-10 pb-5 text-center text-xs text-white/45">
        © {new Date().getFullYear()} Cobi Bread Vietnam — Security Portal
      </footer>
    </div>
  );
}

export default ChangePasswordForm;
