'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Loader2,
  Mail,
  PackageCheck,
  Percent,
  Phone,
  Send,
  Snowflake,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { b2bRfqApi } from '@/services/b2bRfqService';
import { categoriesApi } from '@/services/categoryService';
import {
  buildRfqItemsPayload,
  deriveInterestsFromQuoteItems,
  useB2bQuoteStore,
} from '@/stores/b2bQuote.store';
import { useMounted } from '@/hooks/useMounted';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { getLocalizedCategoryName, useTranslation } from '@/i18n';
import { getApiErrorMessage } from '@/utils/error';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { B2bRfq, BusinessType, Category } from '@/types';

const BUSINESS_TYPES: readonly BusinessType[] = [
  'CAFE',
  'HOTEL',
  'RESTAURANT',
  'DISTRIBUTOR',
  'OTHER',
] as const;

const BUSINESS_TYPE_ENUM = z.enum([
  'CAFE',
  'HOTEL',
  'RESTAURANT',
  'DISTRIBUTOR',
  'OTHER',
]);

function B2bRfqFormInner() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const mounted = useMounted();
  const {
    items: quoteItems,
    updateQuantity: updateQuoteItemQty,
    removeItem: removeQuoteItem,
    clearItems: clearQuoteItems,
  } = useB2bQuoteStore();
  const safeQuoteItems = useMemo(
    () => (mounted ? quoteItems : []),
    [mounted, quoteItems]
  );
  const searchParams = useSearchParams();
  const interestParam = searchParams.get('interest')?.trim() || '';
  const [submittedRfq, setSubmittedRfq] = useState<B2bRfq | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const appliedInterestRef = useRef<string>('');

  const { data: categories = [], isLoading: isLoadingCategories } = useQuery<Category[]>({
    queryKey: ['b2b-rfq-categories', locale],
    queryFn: () => categoriesApi.getAll(locale),
  });

  useRealtimeEvent(REALTIME_EVENTS.CATEGORY_UPDATED, () => {
    queryClient.invalidateQueries({ queryKey: ['b2b-rfq-categories'] });
  });

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [categories]);

  const categoryLabels = useMemo(() => {
    const names = sortedCategories
      .map((cat) => getLocalizedCategoryName(cat, locale).trim())
      .filter((name) => name.length > 0);
    return Array.from(new Set(names));
  }, [sortedCategories, locale]);

  const schema = useMemo(
    () =>
      z.object({
        companyName: z.string().trim().min(2, t.b2bRfq.errors.companyNameMin),
        contactName: z.string().trim().min(2, t.b2bRfq.errors.contactNameMin),
        email: z.string().trim().email(t.b2bRfq.errors.emailInvalid),
        phone: z
          .string()
          .trim()
          .regex(/^[0-9+\-\s().]{8,18}$/, t.b2bRfq.errors.phoneInvalid),
        businessType: BUSINESS_TYPE_ENUM,
        expectedVolume: z.string().trim().min(2, t.b2bRfq.errors.expectedVolumeMin),
        productInterests: z
          .array(z.string().trim().min(1))
          .min(1, t.b2bRfq.errors.productInterestsMin),
        notes: z.string().optional(),
      }),
    [t]
  );

  type FormValues = z.infer<typeof schema>;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyName: '',
      contactName: '',
      email: '',
      phone: '',
      businessType: 'CAFE',
      expectedVolume: '',
      productInterests: [],
      notes: '',
    },
  });

  const selectedInterests = useWatch({
    control,
    name: 'productInterests',
  });

  // Pre-tick matching category from ?interest=<categoryName> once categories load
  useEffect(() => {
    if (!interestParam) return;
    if (appliedInterestRef.current === `${interestParam}:${locale}` && getValues('productInterests').length > 0) {
      return;
    }

    const normalized = interestParam.toLowerCase();
    const matchedCat = sortedCategories.find((cat) => {
      const candidates = [
        cat.name,
        cat.nameEn || '',
        cat.slug,
        getLocalizedCategoryName(cat, locale),
      ];
      return candidates.some((c) => c.trim().toLowerCase() === normalized);
    });

    const resolvedLabel = matchedCat
      ? getLocalizedCategoryName(matchedCat, locale).trim()
      : interestParam;

    if (!resolvedLabel) return;

    const current = getValues('productInterests') || [];
    if (!current.includes(resolvedLabel)) {
      setValue('productInterests', [...current, resolvedLabel], {
        shouldValidate: false,
        shouldDirty: false,
      });
    }
    appliedInterestRef.current = `${interestParam}:${locale}`;
  }, [interestParam, sortedCategories, locale, setValue, getValues]);

  // Auto-derive productInterests from selected quote cart items (without erasing manual choices)
  useEffect(() => {
    if (safeQuoteItems.length === 0) return;
    const derived = deriveInterestsFromQuoteItems(safeQuoteItems, locale);
    if (derived.length === 0) return;

    const current = getValues('productInterests') || [];
    const merged = [...current];
    let changed = false;

    for (const label of derived) {
      const normalized = label.toLowerCase();
      const matchedCat = sortedCategories.find((cat) =>
        [cat.name, cat.nameEn || '', cat.slug, getLocalizedCategoryName(cat, locale)].some(
          (c) => c.trim().toLowerCase() === normalized
        )
      );
      const canonical = matchedCat ? getLocalizedCategoryName(matchedCat, locale).trim() : label;
      if (canonical && !merged.some((m) => m.toLowerCase() === canonical.toLowerCase())) {
        merged.push(canonical);
        changed = true;
      }
    }

    if (changed) {
      setValue('productInterests', merged, { shouldValidate: true, shouldDirty: false });
    }
  }, [safeQuoteItems, sortedCategories, locale, setValue, getValues]);

  const selectableChips = useMemo(() => {
    if (!interestParam) return categoryLabels;
    const existsInCategories = categoryLabels.some(
      (label) => label.toLowerCase() === interestParam.toLowerCase()
    );
    if (existsInCategories || sortedCategories.length > 0) {
      const normalized = interestParam.toLowerCase();
      const matched = sortedCategories.some((cat) =>
        [cat.name, cat.nameEn || '', cat.slug].some(
          (c) => c.trim().toLowerCase() === normalized
        )
      );
      if (matched || existsInCategories) return categoryLabels;
    }
    return [interestParam, ...categoryLabels];
  }, [categoryLabels, interestParam, sortedCategories]);

  const volumePresets = useMemo(
    () => [
      t.b2bRfq.expectedVolumePresets.v1,
      t.b2bRfq.expectedVolumePresets.v2,
      t.b2bRfq.expectedVolumePresets.v3,
      t.b2bRfq.expectedVolumePresets.v4,
    ],
    [t]
  );

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const itemsPayload =
        safeQuoteItems.length > 0 ? buildRfqItemsPayload(safeQuoteItems) : undefined;
      return b2bRfqApi.create({
        companyName: values.companyName.trim(),
        contactName: values.contactName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        businessType: values.businessType,
        expectedVolume: values.expectedVolume.trim(),
        productInterests: values.productInterests,
        ...(itemsPayload ? { items: itemsPayload } : {}),
        notes: values.notes?.trim() || undefined,
      });
    },
    onSuccess: (created) => {
      setSubmittedRfq(created);
      setCopiedCode(false);
      clearQuoteItems();
      toast.success(t.b2bRfq.submitSuccessToast);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, t.b2bRfq.submitErrorToast));
    },
  });

  const getBusinessTypeLabel = (type: string) =>
    t.b2bRfq.businessTypes[type as BusinessType] || type;

  const handleToggleCategory = (categoryName: string) => {
    const current = getValues('productInterests') || [];
    const nextList = current.includes(categoryName)
      ? current.filter((item) => item !== categoryName)
      : [...current, categoryName];

    setValue('productInterests', nextList, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const handleCopyRfqCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success(t.b2bRfq.copiedCodeToast);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error(t.b2bRfq.submitErrorToast);
    }
  };

  const handleResetForm = () => {
    setSubmittedRfq(null);
    setCopiedCode(false);
    appliedInterestRef.current = '';
    reset();
  };

  const trackHref = useMemo(() => {
    if (!submittedRfq) return '/b2b/requests';
    const params = new URLSearchParams();
    if (submittedRfq.rfqCode) params.set('code', submittedRfq.rfqCode);
    if (submittedRfq.email) params.set('email', submittedRfq.email);
    const qs = params.toString();
    return qs ? `/b2b/requests?${qs}` : '/b2b/requests';
  }, [submittedRfq]);

  return (
    <section
      id="rfq-form"
      className="py-20 bg-gradient-to-b from-[#FAF5EE] via-[#FDFBF7] to-white border-t border-orange-100/80 scroll-mt-28"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left narrative column */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-36">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-100/80 border border-orange-200 text-[#B45309] text-xs font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-[#F37021]" />
              {t.b2bRfq.badge}
            </span>

            <h2 className="text-3xl sm:text-4xl font-black font-serif text-[#231812] leading-tight">
              {t.b2bRfq.title}
            </h2>

            <p className="text-[#5C493E] text-base leading-relaxed">
              {t.b2bRfq.subtitle}
            </p>

            <div className="space-y-3.5 pt-2">
              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-[#EFE4D8] shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F37021] flex items-center justify-center shrink-0">
                  <Percent className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#231812] pt-2">
                  {t.b2bRfq.trustLine1}
                </p>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-[#EFE4D8] shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#231812] pt-2">
                  {t.b2bRfq.trustLine2}
                </p>
              </div>

              <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white border border-[#EFE4D8] shadow-xs">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <Snowflake className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#231812] pt-2">
                  {t.b2bRfq.trustLine3}
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[#231812] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-orange-300">
                  Hotline B2B 24/7
                </p>
                <p className="text-lg font-black tabular-nums">0909 459 387</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="tel:0909459387"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  0909 459 387
                </a>
                <a
                  href="mailto:b2b@cobibread.vn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  b2b@cobibread.vn
                </a>
              </div>
            </div>
          </div>

          {/* Right Form / Confirmation Card */}
          <div className="lg:col-span-7 min-w-0">
            <div className="rounded-[28px] bg-white border border-[#EFE4D8] shadow-[0_24px_60px_-24px_rgba(35,24,18,0.14)] p-4 sm:p-8 lg:p-10">
              {submittedRfq ? (
                <div className="py-4 space-y-6 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>

                  <div className="space-y-2 max-w-lg mx-auto">
                    <h3 className="text-2xl font-black font-serif text-[#231812]">
                      {t.b2bRfq.successTitle}
                    </h3>
                    <p className="text-sm text-[#5C493E] leading-relaxed">
                      {t.b2bRfq.successSubtitle}
                    </p>
                  </div>

                  {/* Highlighted RFQ Code with Copy Button */}
                  <div className="rounded-2xl bg-[#231812] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                        {t.b2bRfq.rfqCodeLabel}
                      </p>
                      <p className="text-xl sm:text-2xl font-mono font-black tracking-tight text-white mt-0.5">
                        {submittedRfq.rfqCode || submittedRfq.id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyRfqCode(submittedRfq.rfqCode || submittedRfq.id)
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-[#F37021] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-emerald-300" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{t.b2bRfq.copyCodeBtn}</span>
                    </button>
                  </div>

                  <div className="rounded-2xl bg-[#FAF5EE] border border-[#EFE4D8] p-5 text-left space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs font-semibold text-[#7A6356]">
                          {t.b2bRfq.successCompanyLabel}
                        </p>
                        <p className="font-bold text-[#231812]">
                          {submittedRfq.companyName}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#7A6356]">
                          {t.b2bRfq.successContactLabel}
                        </p>
                        <p className="font-bold text-[#231812]">
                          {submittedRfq.contactName} • {submittedRfq.phone}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#7A6356]">
                          {t.b2bRfq.successTypeLabel}
                        </p>
                        <p className="font-bold text-[#231812]">
                          {getBusinessTypeLabel(submittedRfq.businessType)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#7A6356]">
                          {t.b2bRfq.successVolumeLabel}
                        </p>
                        <p className="font-bold text-[#231812]">
                          {submittedRfq.expectedVolume || t.b2bRfq.notProvided}
                        </p>
                      </div>
                    </div>

                    {submittedRfq.productInterests &&
                    submittedRfq.productInterests.length > 0 ? (
                      <div className="pt-2 border-t border-[#EFE4D8]">
                        <p className="text-xs font-semibold text-[#7A6356] mb-1.5">
                          {t.b2bRfq.productInterestsLabel}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {submittedRfq.productInterests.map((item) => (
                            <span
                              key={item}
                              className="px-2.5 py-1 rounded-full bg-white border border-orange-200 text-xs font-bold text-[#B45309]"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5 inline-block">
                    {t.b2bRfq.successNextStep}
                  </p>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                    <Link
                      href={trackHref}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-sm font-bold text-white shadow-md shadow-[#F37021]/20 transition-all"
                    >
                      <ClipboardList className="w-4 h-4" />
                      <span>{t.b2bRfq.trackNowBtn}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>

                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-[#E5D5C5] text-sm font-bold text-[#231812] hover:border-[#F37021] hover:text-[#F37021] transition-colors cursor-pointer"
                    >
                      {t.b2bRfq.submitAnotherBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit((values) => mutation.mutate(values))}
                  noValidate
                  className="space-y-5"
                >
                  {interestParam ? (
                    <div className="rounded-xl bg-orange-50/90 border border-orange-200 px-3.5 py-2.5 text-xs font-semibold text-[#9A3412] flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#F37021] shrink-0" />
                      <span>
                        {t.b2bRfq.prefilledFromCatalog}{' '}
                        <strong className="font-bold">{interestParam}</strong>
                      </span>
                    </div>
                  ) : null}

                  {/* Company & Contact */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="rfq-companyName"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                      >
                        {t.b2bRfq.companyNameLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-4 h-4 text-[#9C8577] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="rfq-companyName"
                          type="text"
                          placeholder={t.b2bRfq.companyNamePlaceholder}
                          {...register('companyName')}
                          className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all"
                        />
                      </div>
                      {errors.companyName ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.companyName.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="rfq-contactName"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                      >
                        {t.b2bRfq.contactNameLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="rfq-contactName"
                        type="text"
                        placeholder={t.b2bRfq.contactNamePlaceholder}
                        {...register('contactName')}
                        className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all"
                      />
                      {errors.contactName ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.contactName.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Email & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="rfq-email"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                      >
                        {t.b2bRfq.emailLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="rfq-email"
                        type="email"
                        placeholder={t.b2bRfq.emailPlaceholder}
                        {...register('email')}
                        className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all"
                      />
                      {errors.email ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.email.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="rfq-phone"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                      >
                        {t.b2bRfq.phoneLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="rfq-phone"
                        type="tel"
                        placeholder={t.b2bRfq.phonePlaceholder}
                        {...register('phone')}
                        className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all"
                      />
                      {errors.phone ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.phone.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Business Type (Shadcn Select strictly with 5 enum keys) & Expected Volume */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]">
                        {t.b2bRfq.businessTypeLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <Controller
                        control={control}
                        name="businessType"
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger className="w-full !h-11 rounded-xl border-[#E5D5C5] bg-[#FDFBF7] px-3.5 text-sm font-semibold text-[#231812] focus:ring-[#F37021]/25 focus:border-[#F37021]">
                              <SelectValue
                                placeholder={t.b2bRfq.businessTypePlaceholder}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {BUSINESS_TYPES.map((typeKey) => (
                                <SelectItem key={typeKey} value={typeKey}>
                                  {t.b2bRfq.businessTypes[typeKey]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      {errors.businessType ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.businessType.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="rfq-expectedVolume"
                        className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                      >
                        {t.b2bRfq.expectedVolumeLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <Controller
                        control={control}
                        name="expectedVolume"
                        render={({ field }) => (
                          <div className="space-y-2">
                            <input
                              id="rfq-expectedVolume"
                              type="text"
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              placeholder={t.b2bRfq.expectedVolumePlaceholder}
                              className="w-full h-11 px-4 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all"
                            />
                            <div className="flex flex-wrap gap-1.5">
                              {volumePresets.map((preset) => {
                                const isActive = field.value === preset;
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => field.onChange(preset)}
                                    className={`min-h-[36px] px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                      isActive
                                        ? 'bg-[#231812] text-white border-[#231812]'
                                        : 'bg-[#FAF5EE] text-[#5C493E] border-[#EFE4D8] hover:border-[#F37021]/50 hover:text-[#F37021]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      />
                      {errors.expectedVolume ? (
                        <p className="text-xs font-semibold text-red-600">
                          {errors.expectedVolume.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Selected Specific Products from B2B Catalog (items: [{ productId, quantity }]) */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]">
                        {t.b2bQuote.selectedItemsSectionTitle}
                        {safeQuoteItems.length > 0 ? ` (${safeQuoteItems.length})` : ''}
                      </label>
                      <Link
                        href="/b2b/catalog"
                        className="text-xs font-bold text-[#F37021] hover:underline inline-flex items-center gap-1"
                      >
                        <span>{t.b2bQuote.browseCatalogLink}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    {safeQuoteItems.length > 0 ? (
                      <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#FAF5EE] border border-orange-200/80">
                        <p className="text-[11px] text-[#7A6356]">
                          {t.b2bQuote.selectedItemsSectionHint}
                        </p>
                        <div className="space-y-2">
                          {safeQuoteItems.map((item) => {
                            const displayName =
                              locale === 'en' && item.nameEn ? item.nameEn : item.name;
                            return (
                              <div
                                key={item.productId}
                                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-2.5 rounded-xl bg-white border border-[#EFE4D8]"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <img
                                    src={item.image || BRAND_ASSETS.heroImage}
                                    alt={displayName}
                                    className="w-11 h-11 rounded-lg object-cover border border-stone-200 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#231812] truncate">
                                      {displayName}
                                    </p>
                                    <p className="text-[11px] font-mono text-stone-500">
                                      {item.sku}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600">
                                    <span>{t.b2bQuote.expectedQtyLabel}:</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100000}
                                      value={item.quantity}
                                      onChange={(e) => {
                                        const val = Number(e.target.value);
                                        if (!Number.isNaN(val) && val >= 1) {
                                          updateQuoteItemQty(item.productId, val);
                                        }
                                      }}
                                      aria-label={`${t.b2bQuote.expectedQtyLabel} ${displayName}`}
                                      className="w-20 h-9 px-2 rounded-lg border border-[#E5D5C5] bg-[#FDFBF7] text-center font-bold text-xs text-[#231812] focus:outline-none focus:border-[#F37021]"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => removeQuoteItem(item.productId)}
                                    title={t.b2bQuote.removeItemBtn}
                                    aria-label={t.b2bQuote.removeItemBtn}
                                    className="w-9 h-9 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-[#FDFBF7] border border-dashed border-[#E5D5C5] text-xs text-[#7A6356] flex flex-wrap items-center justify-between gap-2">
                        <span>{t.b2bQuote.emptySelectedItemsHint}</span>
                      </div>
                    )}
                  </div>

                  {/* Dynamic Category Chips synced from GET /categories (productInterests: string[]) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]">
                        {t.b2bRfq.productInterestsLabel}{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <span className="text-[11px] text-[#7A6356]">
                        {t.b2bRfq.productInterestsHint}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 p-3.5 rounded-2xl bg-[#FDFBF7] border border-[#EFE4D8]">
                      {isLoadingCategories ? (
                        <div className="flex items-center gap-2 text-xs font-medium text-[#7A6356] py-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F37021]" />
                          <span>{t.b2bRfq.loadingCategories}</span>
                        </div>
                      ) : selectableChips.length === 0 ? (
                        <span className="text-xs text-[#7A6356]">
                          {t.b2bRfq.noCategoriesAvailable}
                        </span>
                      ) : (
                        selectableChips.map((categoryName) => {
                          const active = (selectedInterests || []).includes(categoryName);
                          return (
                            <button
                              key={categoryName}
                              type="button"
                              onClick={() => handleToggleCategory(categoryName)}
                              aria-pressed={active}
                              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer max-w-full ${
                                active
                                  ? 'bg-[#F37021] text-white border-[#F37021] shadow-xs'
                                  : 'bg-white text-[#4A3B32] border-[#E5D5C5] hover:border-[#F37021]/60 hover:text-[#F37021]'
                              }`}
                            >
                              {active ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                              <span className="truncate">{categoryName}</span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {errors.productInterests ? (
                      <p className="text-xs font-semibold text-red-600">
                        {errors.productInterests.message}
                      </p>
                    ) : null}
                  </div>

                  {/* Notes */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="rfq-notes"
                      className="block text-xs font-extrabold uppercase tracking-wider text-[#4A3B32]"
                    >
                      {t.b2bRfq.notesLabel}
                    </label>
                    <textarea
                      id="rfq-notes"
                      rows={3}
                      placeholder={t.b2bRfq.notesPlaceholder}
                      {...register('notes')}
                      className="w-full p-3.5 rounded-xl border border-[#E5D5C5] bg-[#FDFBF7] text-sm font-medium text-[#231812] placeholder:text-[#A38E80] focus:outline-none focus:ring-2 focus:ring-[#F37021]/25 focus:border-[#F37021] focus:bg-white transition-all resize-y"
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={mutation.isPending}
                    className="w-full h-12 rounded-full bg-[#F37021] hover:bg-[#D95D14] disabled:opacity-60 text-white font-black text-sm tracking-wide shadow-lg shadow-[#F37021]/25 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {mutation.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t.b2bRfq.submittingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>{t.b2bRfq.submitBtn}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function B2bRfqForm() {
  return (
    <Suspense
      fallback={
        <section id="rfq-form" className="py-20 bg-[#FAF5EE] border-t border-orange-100/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-[#F37021]" />
          </div>
        </section>
      }
    >
      <B2bRfqFormInner />
    </Suspense>
  );
}

export default B2bRfqForm;
