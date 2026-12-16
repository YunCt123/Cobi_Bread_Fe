'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Sparkles,
  Flame,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { authApi } from '@/services/authService';
import { useAuthStore } from '@/stores/auth.store';
import { useTranslation } from '@/hooks/useTranslation';
import { BRAND_ASSETS } from '@/data/cobi-content';

type FocusedField = 'fullName' | 'email' | 'phone' | 'password' | null;

export function RegisterForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((s) => s.setAuth);
  const { t, locale, setLocale } = useTranslation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedPhone = phone.trim();
    if (trimmedPhone && !/^[0-9+\-\s().]{8,18}$/.test(trimmedPhone)) {
      setError(
        locale === 'en'
          ? 'Please enter a valid phone number (8–18 digits).'
          : 'Vui lòng nhập số điện thoại hợp lệ (8–18 ký tự số).'
      );
      return;
    }

    setIsLoading(true);

    try {
      const res = await authApi.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
      });
      const syncedUser = {
        ...res.user,
        phone: res.user.phone ?? (trimmedPhone || null),
      };
      setAuth(syncedUser, res.accessToken || '');
      queryClient.removeQueries({ queryKey: ['my-profile'] });
      toast.success(
        locale === 'en'
          ? 'Account created! Welcome to Cobi Bread.'
          : 'Đăng ký tài khoản thành công! Chào mừng đến với Cobi Bread.'
      );
      router.push('/');
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string | string[] } } };
      const msg = axiosErr.response?.data?.message;
      setError(
        Array.isArray(msg)
          ? msg[0]
          : msg ||
            (locale === 'en'
              ? 'Could not register account. Please try again.'
              : 'Không thể tạo tài khoản. Vui lòng thử lại.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const passwordValid = password.length >= 8;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#18100C] flex flex-col justify-between selection:bg-[#F37021] selection:text-white">
      {/* Full-bleed Artisan Bakery Background Image + Warm Espresso-Amber Gradient */}
      <div className="absolute inset-0 z-0">
        <Image
          src={BRAND_ASSETS.heroSecondaryImage}
          alt="Cobi Bread Artisan Bakery"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center scale-105 opacity-35 transition-transform duration-1000"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#18100C]/95 via-[#231812]/85 to-[#3A2214]/90" />
        <div className="pointer-events-none absolute -top-32 -right-32 h-[480px] w-[480px] rounded-full bg-[#F37021]/20 blur-[130px]" />
        <div className="pointer-events-none absolute -bottom-32 -left-32 h-[520px] w-[520px] rounded-full bg-[#D99B26]/15 blur-[140px]" />
      </div>

      {/* Top Navigation Bar: Back to Home + VI | EN Switcher */}
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-4 pt-5 sm:px-8 sm:pt-7">
        <Link
          href="/"
          className="group inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs sm:text-sm font-semibold text-white/90 backdrop-blur-md transition-all duration-200 hover:border-[#F37021]/50 hover:bg-white/15 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 text-[#F37021] transition-transform duration-200 group-hover:-translate-x-1" />
          <span>{t.auth.backToHome}</span>
        </Link>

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
      </header>

      {/* Main Split-Screen Container */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-center px-4 py-8 sm:px-8 lg:py-10">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Editorial Brand Showcase (Desktop 7 cols) */}
          <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-center lg:pr-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#F37021]/40 bg-[#F37021]/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-widest text-[#FFB07C] mb-6">
              <Sparkles className="h-3.5 w-3.5 text-[#F37021]" />
              <span>{t.auth.joinMemberBadge}</span>
            </div>

            <h1 className="font-display text-4xl xl:text-5xl font-bold leading-[1.15] tracking-tight text-[#FDFBF7] mb-5">
              “{t.auth.brandTagline}”
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#E8DDD5]/85 mb-9">
              {t.auth.brandDesc}
            </p>

            {/* 2 Glassmorphism Highlight Cards */}
            <div className="grid grid-cols-2 gap-4 max-w-xl">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md transition-all duration-300 hover:border-[#F37021]/40 hover:bg-white/15">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#F37021]/20 text-[#F37021]">
                  <Flame className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">
                  {t.auth.highlight1Title}
                </h2>
                <p className="text-xs leading-relaxed text-white/70">
                  {t.auth.highlight1Desc}
                </p>
              </div>

              <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md transition-all duration-300 hover:border-[#F37021]/40 hover:bg-white/15">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">
                  {t.auth.highlight2Title}
                </h2>
                <p className="text-xs leading-relaxed text-white/70">
                  {t.auth.highlight2Desc}
                </p>
              </div>
            </div>

            {/* Secondary Bakery Preview Strip */}
            <div className="mt-6 flex items-center gap-4 max-w-xl rounded-2xl border border-white/10 bg-black/30 p-3.5 backdrop-blur-md">
              <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/15">
                <Image
                  src={BRAND_ASSETS.heroImage}
                  alt="Artisan Japanese Bakery"
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#F37021]">
                  Member Privileges
                </p>
                <p className="text-xs text-white/80 line-clamp-2 mt-0.5">
                  {locale === 'en'
                    ? 'Save delivery addresses, track orders in real time, and reorder your favorite pastries in one tap.'
                    : 'Lưu sổ địa chỉ giao hàng, theo dõi trạng thái đơn trực tuyến và đặt lại món bánh yêu thích chỉ với 1 chạm.'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Glassmorphic Register Form Card (Desktop 5 cols) */}
          <div className="w-full max-w-md mx-auto lg:col-span-5 lg:max-w-none animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-[#FDFBF7]/95 p-6 sm:p-8 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.6)] backdrop-blur-xl">
              {/* Top Accent Bar */}
              <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#F37021] via-[#D99B26] to-[#F37021]" />

              {/* Brand Logo & Heading */}
              <div className="mb-6 text-center">
                <Link href="/" className="inline-flex flex-col items-center group">
                  <div className="relative h-12 w-32 transition-transform duration-300 group-hover:scale-105">
                    <Image
                      src={BRAND_ASSETS.logo}
                      alt="Cobi Bread — Since 2019"
                      fill
                      sizes="128px"
                      className="object-contain"
                      priority
                    />
                  </div>
                </Link>
                <h2 className="mt-3 font-display text-2xl sm:text-[26px] font-bold text-[#231812]">
                  {t.auth.registerHeading}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#6B5A4E]">
                  {t.auth.registerSubtitle}
                </p>
              </div>

              {/* Error Alert */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/90 p-3.5 text-xs sm:text-sm text-red-700 animate-in fade-in duration-200"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span className="font-medium">{error}</span>
                </div>
              )}

              {/* Register Form */}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="register-fullname"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
                  >
                    {t.auth.fullNameLabel}
                  </label>
                  <div className="relative">
                    <User
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors duration-200 ${
                        focusedField === 'fullName' ? 'text-[#F37021]' : 'text-[#8E7A6B]'
                      }`}
                    />
                    <input
                      id="register-fullname"
                      type="text"
                      name="name"
                      autoComplete="name"
                      required
                      value={fullName}
                      onFocus={() => setFocusedField('fullName')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.checkoutPage.fullNamePlaceholder}
                      className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-4 py-2.5 text-sm text-[#231812] placeholder:text-[#8E7A6B]/60 transition-all duration-200 focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="register-email"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
                  >
                    {t.auth.emailLabel}
                  </label>
                  <div className="relative">
                    <Mail
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors duration-200 ${
                        focusedField === 'email' ? 'text-[#F37021]' : 'text-[#8E7A6B]'
                      }`}
                    />
                    <input
                      id="register-email"
                      type="email"
                      name="email"
                      autoComplete="email"
                      spellCheck={false}
                      required
                      value={email}
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="banhmi@cobibread.vn"
                      className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-4 py-2.5 text-sm text-[#231812] placeholder:text-[#8E7A6B]/60 transition-all duration-200 focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="register-phone"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
                  >
                    {locale === 'en' ? 'Phone Number (Optional)' : 'Số điện thoại (Tùy chọn)'}
                  </label>
                  <div className="relative">
                    <Phone
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors duration-200 ${
                        focusedField === 'phone' ? 'text-[#F37021]' : 'text-[#8E7A6B]'
                      }`}
                    />
                    <input
                      id="register-phone"
                      type="tel"
                      name="tel"
                      autoComplete="tel"
                      value={phone}
                      onFocus={() => setFocusedField('phone')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0901 234 567"
                      className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-4 py-2.5 text-sm text-[#231812] placeholder:text-[#8E7A6B]/60 transition-all duration-200 focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="register-password"
                    className="block text-xs font-bold uppercase tracking-wider text-[#4A3222] mb-1.5"
                  >
                    {t.auth.passwordMinLabel}
                  </label>
                  <div className="relative">
                    <Lock
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors duration-200 ${
                        focusedField === 'password' ? 'text-[#F37021]' : 'text-[#8E7A6B]'
                      }`}
                    />
                    <input
                      id="register-password"
                      type={showPassword ? 'text' : 'password'}
                      name="new-password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-xl border border-[#E5DCD3] bg-white pl-10 pr-11 py-2.5 text-sm text-[#231812] placeholder:text-[#8E7A6B]/60 transition-all duration-200 focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#8E7A6B] transition-colors hover:bg-[#F5EFE6] hover:text-[#231812] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div
                      className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-medium ${
                        passwordValid ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {passwordValid
                          ? locale === 'en'
                            ? 'Strong password length'
                            : 'Độ dài mật khẩu hợp lệ'
                          : t.auth.passwordMinLabel}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="group relative mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#F37021] py-3.5 px-5 text-sm font-bold text-white shadow-lg shadow-[#F37021]/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#D95F16] hover:shadow-xl hover:shadow-[#F37021]/30 active:translate-y-0 disabled:opacity-60 disabled:pointer-events-none cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t.auth.registering}</span>
                    </>
                  ) : (
                    <>
                      <span>{t.auth.registerBtn}</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </>
                  )}
                </button>
              </form>

              {/* Login Link */}
              <div className="mt-6 border-t border-[#E8DFD5] pt-4 text-center">
                <p className="text-xs sm:text-sm text-[#6B5A4E]">
                  {t.auth.hasAccount}{' '}
                  <Link
                    href="/login"
                    className="font-bold text-[#F37021] underline-offset-4 hover:underline"
                  >
                    {t.auth.loginNowLink}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Footer Note */}
      <footer className="relative z-10 pb-5 text-center text-xs text-white/45">
        © {new Date().getFullYear()} Cobi Bread Vietnam — Fresh Japanese Bakery Every Day
      </footer>
    </div>
  );
}

export default RegisterForm;
