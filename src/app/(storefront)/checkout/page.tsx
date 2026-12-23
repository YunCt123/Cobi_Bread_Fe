'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  ChevronRight,
  Store,
  Clock,
  Zap,
  CheckCircle2,
  Snowflake,
  ShoppingBag,
  ArrowRight,
  Wallet,
  Building2,
  ClipboardList,
  AlertTriangle,
  AlertCircle,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Briefcase,
} from 'lucide-react';
import { BankTransferVnpayPanel } from '@/components/storefront/BankTransferVnpayPanel';
import { VietQrPaymentPanel } from '@/components/storefront/VietQrPaymentPanel';
import { PayosPaymentPanel } from '@/components/storefront/PayosPaymentPanel';
import { usePayosAvailability } from '@/hooks/usePayosAvailability';
import { useCartStore } from '@/stores/cart.store';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { inventoryApi, ordersApi, paymentsApi, userService } from '@/services';
import type { ActivePaymentMethod, DeliveryType, Order } from '@/types';
import { formatVND, getStorageBadge } from '@/components/storefront/ProductCard';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { getApiErrorMessage } from '@/utils/error';
import { getDefaultAddress, normalizeAddresses } from '@/utils/address';
import {
  formatOrderShippingFee,
  getOrderMoneyBreakdown,
} from '@/utils/orderBreakdown';
import {
  clampQuantityToStock,
  resolveProductStockFromSnapshot,
  validateCartStockForBranch,
} from '@/utils/stock';
import { resolveCartItemPricing, resolveOrderSource } from '@/utils/b2bPricing';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { getLocalizedRegionLabel } from '@/utils/location';
import { useMounted } from '@/hooks/useMounted';
import {
  useTranslation,
  getLocalizedProductName,
  getLocalizedBranchName,
  getLocalizedBranchAddress,
} from '@/i18n';

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const {
    items,
    getTotalPrice,
    hasMixedStorage,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCartStore();
  const { user, isAuthenticated } = useAuthStore();
  const { selectedBranch, openLocationModal } = useBranchStore();
  const { t, locale } = useTranslation();

  const mounted = useMounted();
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('EXPRESS_NOW');
  const [paymentMethod, setPaymentMethod] = useState<ActivePaymentMethod>('COD');
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [isVerifyingStock, setIsVerifyingStock] = useState(false);

  const safeItems = useMemo(() => (mounted ? items : []), [mounted, items]);
  const activeBranch = mounted ? selectedBranch : null;
  const activeUserRole = mounted ? user?.role : null;
  const clientSubtotal = mounted ? getTotalPrice(activeUserRole) : 0;
  const isMixed = mounted ? hasMixedStorage() : false;
  const defaultShippingFee = deliveryType === 'PICKUP' ? 0 : 25000;

  // Live BE quote (FEFO batches + near-expiry discount + shipping fee)
  const quoteKey = safeItems.map((i) => `${i.productId}:${i.quantity}`).join(',');
  const {
    data: orderQuote,
    error: orderQuoteError,
    isFetching: isQuoting,
  } = useQuery({
    queryKey: [
      'checkout-order-quote',
      activeBranch?.id ?? null,
      deliveryType,
      quoteKey,
      activeUserRole ?? 'GUEST',
    ],
    queryFn: () =>
      ordersApi.quote({
        branchId: activeBranch!.id,
        items: safeItems.map((entry) => ({
          productId: entry.productId,
          quantity: entry.quantity,
        })),
        deliveryType,
      }),
    enabled: Boolean(mounted && activeBranch?.id && safeItems.length > 0 && !createdOrder),
    retry: false,
    staleTime: 10_000,
  });

  const quoteErrorMessage = orderQuoteError
    ? getApiErrorMessage(
        orderQuoteError,
        locale === 'en'
          ? 'Unable to verify branch prices and stock for this cart.'
          : 'Không thể tính giá theo tồn kho chi nhánh hiện tại.'
      )
    : null;

  const subtotal = orderQuote ? orderQuote.subtotal : clientSubtotal;
  const shippingFee = orderQuote ? orderQuote.shippingFee : defaultShippingFee;
  const displayTotal = orderQuote ? orderQuote.totalAmount : subtotal + shippingFee;
  const nearExpiryDiscountTotal = orderQuote?.nearExpiryDiscountTotal ?? 0;
  const priceChangedFromCart = Boolean(
    orderQuote && orderQuote.subtotal !== clientSubtotal
  );

  // Live payOS active status flag from BE (fails safe to false -> keeps VietQR fallback)
  const { payosActive } = usePayosAvailability();

  // Live VietQR payment availability for selected branch (never exposes sensitive bank account)
  const { data: branchQrAvailability } = useQuery({
    queryKey: ['branch-qr-availability', activeBranch?.id],
    queryFn: () => paymentsApi.getBranchQrAvailability(activeBranch!.id),
    enabled: Boolean(mounted && activeBranch?.id),
    staleTime: 30_000,
  });

  const isVietQrEnabledForBranch = Boolean(branchQrAvailability?.vietQrEnabled);
  const showManualVietQr = !payosActive && isVietQrEnabledForBranch;
  const effectivePaymentMethod: ActivePaymentMethod =
    paymentMethod === 'PAYOS' && !payosActive
      ? showManualVietQr
        ? 'VIETQR'
        : 'COD'
      : paymentMethod === 'VIETQR' && !showManualVietQr
      ? payosActive
        ? 'PAYOS'
        : 'COD'
      : paymentMethod;

  // Live stock availability snapshot for selected branch (reads availabilityMap[productId] + items fallback)
  const {
    data: branchAvailabilitySnapshot,
    isLoading: isLoadingBranchStock,
  } = useQuery({
    queryKey: ['branch-availability-snapshot', activeBranch?.id, locale],
    queryFn: () => inventoryApi.getBranchAvailabilitySnapshot(activeBranch!.id, locale),
    enabled: Boolean(mounted && activeBranch?.id && safeItems.length > 0),
    staleTime: 15 * 1000,
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.INVENTORY_UPDATED,
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.BRANCH_UPDATED,
    ],
    () => {
      if (activeBranch?.id) {
        queryClient.invalidateQueries({
          queryKey: ['branch-availability-snapshot', activeBranch.id],
        });
        queryClient.invalidateQueries({
          queryKey: ['branch-qr-availability', activeBranch.id],
        });
        queryClient.invalidateQueries({
          queryKey: ['checkout-order-quote', activeBranch.id],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    { enabled: Boolean(mounted) }
  );

  const snapshotHasCatalog = Boolean(
    activeBranch &&
      branchAvailabilitySnapshot &&
      (Object.keys(branchAvailabilitySnapshot.availabilityMap).length > 0 ||
        branchAvailabilitySnapshot.items.length > 0)
  );

  const activeBranchDisplayName = activeBranch
    ? getLocalizedBranchName(activeBranch, locale)
    : branchAvailabilitySnapshot?.branchName || '';

  const stockCheck = useMemo(() => {
    if (!snapshotHasCatalog || !branchAvailabilitySnapshot) {
      return { isValid: true, issues: [] };
    }
    return validateCartStockForBranch(
      safeItems.map((i) => ({
        productId: i.productId,
        name: getLocalizedProductName(i, locale),
        quantity: i.quantity,
      })),
      branchAvailabilitySnapshot
    );
  }, [snapshotHasCatalog, branchAvailabilitySnapshot, safeItems, locale]);

  // React Hook Form + Zod schema (includes customerEmail)
  const checkoutSchema = useMemo(
    () =>
      z
        .object({
          recipientName: z.string().trim().min(2, t.checkoutPage.validationName),
          customerEmail: z.string().trim().email(t.checkoutFlow.validationEmail),
          phone: z
            .string()
            .trim()
            .regex(/^[0-9+\-\s]{9,15}$/, t.checkoutPage.validationPhone),
          address: z.string().trim().optional(),
          note: z.string().trim().optional(),
        })
        .superRefine((vals, ctx) => {
          if (deliveryType !== 'PICKUP' && (!vals.address || vals.address.trim().length < 5)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['address'],
              message: t.checkoutPage.validationAddress,
            });
          }
        }),
    [deliveryType, t]
  );

  type CheckoutFormValues = z.infer<typeof checkoutSchema>;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      recipientName: '',
      customerEmail: '',
      phone: '',
      address: '',
      note: '',
    },
  });

  // Fetch customer profile & saved addresses to autofill default shipping address & email
  const { data: myProfile } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => userService.getMyProfile(),
    enabled: Boolean(mounted && isAuthenticated),
  });

  const savedAddresses = useMemo(
    () => normalizeAddresses(myProfile?.addresses ?? user?.addresses),
    [myProfile?.addresses, user?.addresses]
  );

  const defaultAddress = useMemo(
    () => getDefaultAddress(savedAddresses),
    [savedAddresses]
  );

  useEffect(() => {
    if (!mounted) return;
    const email = myProfile?.email || user?.email || '';
    if (email) {
      setValue('customerEmail', email);
    }
    if (defaultAddress) {
      setValue('recipientName', defaultAddress.recipientName);
      setValue('phone', defaultAddress.phone);
      setValue('address', defaultAddress.address);
    } else if (myProfile || user) {
      const name = myProfile?.fullName || user?.fullName || '';
      const phone = myProfile?.phone || user?.phone || '';
      if (name) setValue('recipientName', name);
      if (phone) setValue('phone', phone);
    }
  }, [mounted, defaultAddress, myProfile, user, setValue]);

  const createOrderMutation = useMutation({
    mutationFn: (values: CheckoutFormValues) => {
      return ordersApi.create({
        branchId: activeBranch?.id,
        customerEmail: values.customerEmail.trim(),
        items: safeItems.map((entry) => ({
          productId: entry.productId,
          quantity: entry.quantity,
        })),
        paymentMethod: effectivePaymentMethod,
        deliveryType,
        shippingAddress: {
          recipientName: values.recipientName.trim(),
          phone: values.phone.trim(),
          address:
            deliveryType === 'PICKUP'
              ? `${t.checkoutPage.pickupMethodName} — ${
                  activeBranch
                    ? getLocalizedBranchName(activeBranch, locale)
                    : t.common.brandName
                }`
              : (values.address || '').trim(),
        },
        note: values.note?.trim() || undefined,
      });
    },
    onSuccess: (order) => {
      setCreatedOrder(order);
      clearCart();
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['portal-orders'] });
      queryClient.invalidateQueries({ queryKey: ['checkout-availability'] });
      queryClient.invalidateQueries({ queryKey: ['branch-availability-snapshot'] });
      queryClient.invalidateQueries({ queryKey: ['product-branch-availability'] });
    },
    onError: (err: unknown) => {
      setServerError(getApiErrorMessage(err, t.checkoutPage.orderErrorFallback));
    },
  });

  const handleSummaryQtyChange = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      removeItem(productId);
      return;
    }

    if (snapshotHasCatalog && branchAvailabilitySnapshot) {
      const stockInfo = resolveProductStockFromSnapshot(
        branchAvailabilitySnapshot,
        productId
      );
      if (!stockInfo.exists) {
        toast.error(t.stockControl.staleProductNotice);
        return;
      }
      const clamped = clampQuantityToStock(nextQty, stockInfo.availableQty);
      if (clamped.outOfStock) {
        toast.warning(t.stockControl.outOfStockAtBranch);
        return;
      }
      updateQuantity(productId, clamped.quantity);
      if (clamped.clamped) {
        toast.warning(
          `${t.stockControl.onlyRemainingPrefix} ${stockInfo.availableQty} ${t.stockControl.atBranchConnector} ${activeBranchDisplayName}`
        );
      }
      return;
    }

    updateQuantity(productId, nextQty);
  };

  const onSubmit = async (values: CheckoutFormValues) => {
    setServerError(null);

    if (!isAuthenticated) {
      setServerError(t.checkoutPage.loginRequiredDesc);
      return;
    }

    if (!activeBranch) {
      setServerError(t.stockControl.branchRequiredDesc);
      toast.error(t.stockControl.branchRequiredTitle);
      openLocationModal();
      return;
    }

    // Mandatory latest stock verification against selectedBranch right before submitting
    setIsVerifyingStock(true);
    try {
      const latestSnapshot = await inventoryApi.getBranchAvailabilitySnapshot(
        activeBranch.id,
        locale
      );

      queryClient.setQueryData(
        ['branch-availability-snapshot', activeBranch.id, locale],
        latestSnapshot
      );

      const branchLabel =
        getLocalizedBranchName(activeBranch, locale) || latestSnapshot.branchName || '';

      const freshValidation = validateCartStockForBranch(
        safeItems.map((i) => ({
          productId: i.productId,
          name: getLocalizedProductName(i, locale),
          quantity: i.quantity,
        })),
        latestSnapshot
      );

      if (!freshValidation.isValid) {
        const firstIssue = freshValidation.issues[0];
        const issueMessage =
          firstIssue.reason === 'STALE_PRODUCT'
            ? `${firstIssue.productName}: ${t.stockControl.staleProductNotice}`
            : firstIssue.reason === 'OUT_OF_STOCK'
            ? `${firstIssue.productName}: ${t.stockControl.outOfStockAtBranch}`
            : `${firstIssue.productName}: ${t.stockControl.onlyRemainingPrefix} ${firstIssue.availableQty} ${t.stockControl.atBranchConnector} ${branchLabel}`;
        setServerError(issueMessage);
        toast.error(issueMessage);
        return;
      }
    } catch {
      setServerError(t.stockControl.verifyStockError);
      toast.error(t.stockControl.verifyStockError);
      return;
    } finally {
      setIsVerifyingStock(false);
    }

    createOrderMutation.mutate(values);
  };

  const getDeliveryName = (dt: DeliveryType) => {
    if (dt === 'EXPRESS_NOW') return t.checkoutPage.expressDeliveryName;
    if (dt === 'SCHEDULED') return t.checkoutPage.scheduledDeliveryName;
    return t.checkoutPage.pickupMethodName;
  };

  if (createdOrder) {
    const createdBreakdown = getOrderMoneyBreakdown(createdOrder);
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4 sm:p-6 py-12 sm:py-16">
        <div className="bg-white rounded-3xl p-6 sm:p-10 max-w-lg w-full text-center space-y-5 border border-stone-200 shadow-lg">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span className="inline-block px-3.5 py-1 rounded-full bg-orange-50 text-[#F37021] text-xs font-mono font-bold border border-orange-200">
                {createdOrder.orderCode}
              </span>
              {resolveOrderSource(createdOrder) === 'B2B' && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-extrabold">
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>{t.b2bRevenue.b2bOrderBadge}</span>
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold text-[#231812]">
              {t.checkoutPage.successTitle}
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              {t.checkoutPage.successDescPrefix}{' '}
              <strong className="text-[#F37021]">{t.common.brandName}</strong>.{' '}
              {t.checkoutPage.successDescMid}{' '}
              <strong className="text-[#231812]">
                {createdOrder.branch
                  ? getLocalizedBranchName(createdOrder.branch, locale)
                  : activeBranch
                  ? getLocalizedBranchName(activeBranch, locale)
                  : t.checkoutPage.nearestBranch}
              </strong>{' '}
              {t.checkoutPage.successDescSuffix}
            </p>
            {createdOrder.customerEmail && (
              <p className="text-xs text-emerald-700 font-semibold">
                {t.checkoutFlow.emailSentNoticePrefix} {createdOrder.customerEmail}
              </p>
            )}
          </div>

          <div className="bg-[#FAF7F2] rounded-2xl p-4 text-xs text-stone-700 space-y-2 text-left border border-stone-200/80">
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.recipientLabel}</span>
              <span className="font-bold">{createdOrder.shippingAddress.recipientName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.phoneLabel}</span>
              <span className="font-bold">{createdOrder.shippingAddress.phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.methodLabel}</span>
              <span className="font-bold">{getDeliveryName(createdOrder.deliveryType)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.paymentSelectedLabel}</span>
              <span className="font-bold font-mono">{createdOrder.paymentMethod}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.subtotalBread}</span>
              <span className="font-bold">
                {formatVND(createdBreakdown.itemsSubtotal, locale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">{t.checkoutPage.shippingFee}</span>
              <span className="font-bold">
                {formatOrderShippingFee(
                  createdBreakdown.shippingFee,
                  createdOrder.deliveryType,
                  locale
                )}
              </span>
            </div>
            {createdBreakdown.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-stone-500">
                  {locale === 'en' ? 'Discount' : 'Giảm giá'}
                </span>
                <span className="font-bold text-emerald-600">
                  -{formatVND(createdBreakdown.discount, locale)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-stone-200">
              <span className="text-stone-500 font-bold">{t.checkoutPage.totalLabel}</span>
              <span className="font-black text-[#F37021] text-sm">
                {formatVND(createdOrder.totalAmount, locale)}
              </span>
            </div>
          </div>

          {createdOrder.paymentMethod === 'BANK_TRANSFER' && (
            <BankTransferVnpayPanel order={createdOrder} />
          )}

          {createdOrder.paymentMethod === 'PAYOS' && (
            <PayosPaymentPanel order={createdOrder} />
          )}

          {createdOrder.paymentMethod === 'VIETQR' && (
            <VietQrPaymentPanel order={createdOrder} />
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Link
              href="/account/orders"
              className="flex-1 py-3.5 px-5 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2"
            >
              <ClipboardList className="w-4 h-4" />
              <span>{t.checkoutPage.viewOrdersBtn}</span>
            </Link>

            <Link
              href="/"
              className="flex-1 py-3.5 px-5 rounded-2xl bg-[#231812] hover:bg-stone-800 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>{t.common.backToHome}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (mounted && safeItems.length === 0) {
    return (
      <div className="min-h-[70vh] bg-[#FAF7F2] flex items-center justify-center px-4 py-10 sm:p-6">
        <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 border border-stone-200 shadow-xs">
          <div className="w-16 h-16 bg-orange-50 text-[#F37021] rounded-full flex items-center justify-center mx-auto">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="font-display text-xl font-bold text-[#231812]">
            {t.checkoutPage.emptyTitle}
          </h2>
          <p className="text-xs text-stone-500">{t.checkoutPage.emptyDesc}</p>
          <Link
            href="/products"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-full bg-[#F37021] text-white text-xs font-bold hover:bg-[#D95D14]"
          >
            {t.checkoutPage.viewMenuBtn}
          </Link>
        </div>
      </div>
    );
  }

  const deliveryOptions: {
    id: DeliveryType;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'EXPRESS_NOW',
      title: t.checkoutPage.expressTitle,
      desc: t.checkoutPage.expressDesc,
      icon: <Zap className="w-4 h-4" />,
    },
    {
      id: 'SCHEDULED',
      title: t.checkoutPage.scheduledTitle,
      desc: t.checkoutPage.scheduledDesc,
      icon: <Clock className="w-4 h-4" />,
    },
    {
      id: 'PICKUP',
      title: t.checkoutPage.pickupTitle,
      desc: t.checkoutPage.pickupDesc,
      icon: <Store className="w-4 h-4" />,
    },
  ];

  // Payment Methods: COD, VNPAY/BANK_TRANSFER, plus payOS (when active) OR manual VietQR fallback (when payOS inactive)
  const paymentOptions: {
    id: ActivePaymentMethod;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'COD',
      title: t.checkoutFlow.codTitle,
      desc: t.checkoutFlow.codDesc,
      icon: <Wallet className="w-4 h-4" />,
    },
    ...(payosActive
      ? [
          {
            id: 'PAYOS' as const,
            title: t.payos.optionTitle,
            desc: t.payos.optionDesc,
            icon: <QrCode className="w-4 h-4" />,
          },
        ]
      : showManualVietQr
      ? [
          {
            id: 'VIETQR' as const,
            title: t.vietQr.optionTitle,
            desc: t.vietQr.optionDesc,
            icon: <QrCode className="w-4 h-4" />,
          },
        ]
      : []),
    {
      id: 'BANK_TRANSFER',
      title: t.checkoutFlow.bankTitle,
      desc: t.checkoutFlow.bankDesc,
      icon: <Building2 className="w-4 h-4" />,
    },
  ];

  const isSubmitDisabled =
    createOrderMutation.isPending ||
    isVerifyingStock ||
    !isAuthenticated ||
    !activeBranch ||
    !stockCheck.isValid;

  return (
    <div className="bg-[#FAF7F2] min-h-screen py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500">
          <Link href="/" className="hover:text-[#F37021]">
            {t.common.home}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link href="/products" className="hover:text-[#F37021]">
            {t.common.products}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-[#231812]">{t.checkoutPage.breadcrumb}</span>
        </nav>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#231812]">
          {t.checkoutPage.title}
        </h1>

        {/* B2B Partner Wholesale Banner */}
        {mounted && user?.role === 'B2B' && (
          <div className="bg-indigo-50/90 border border-indigo-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
            <Briefcase className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="text-xs text-indigo-950 space-y-0.5">
              <strong className="block font-bold">{t.b2bRevenue.b2bCheckoutBannerTitle}</strong>
              <p className="text-indigo-800">{t.b2bRevenue.b2bCheckoutBannerDesc}</p>
            </div>
          </div>
        )}

        {/* Auth Reminder Alert */}
        {mounted && !isAuthenticated && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 space-y-0.5">
                <strong className="block font-bold">{t.checkoutPage.loginRequiredTitle}</strong>
                <p className="text-amber-900">{t.checkoutPage.loginRequiredDesc}</p>
              </div>
            </div>
            <Link
              href="/login?redirect=/checkout"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#231812] hover:bg-black text-white text-xs font-bold shrink-0 self-start sm:self-center"
            >
              <LogIn className="w-3.5 h-3.5 text-[#F37021]" />
              <span>{t.checkoutPage.loginToCheckoutBtn}</span>
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* LEFT: Branch, Customer, Delivery & 2-Method Payment Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="lg:col-span-7 space-y-6 min-w-0">
            {/* Selected Branch Verification Banner */}
            <div
              className={`rounded-3xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                activeBranch
                  ? 'bg-white border-stone-200/80 shadow-xs'
                  : 'bg-amber-50 border-amber-300'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    activeBranch
                      ? 'bg-orange-50 text-[#F37021]'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                    {t.checkoutFlow.fulfillingBranchLabel}
                  </span>
                  {activeBranch ? (
                    <>
                      <p className="font-bold text-sm text-[#231812] flex items-center gap-2 flex-wrap">
                        <span>{getLocalizedBranchName(activeBranch, locale)}</span>
                        {getLocalizedRegionLabel(activeBranch, locale) && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                            {getLocalizedRegionLabel(activeBranch, locale)}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-stone-500 truncate">
                        {getLocalizedBranchAddress(activeBranch, locale)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-sm text-amber-950">
                        {t.stockControl.branchRequiredTitle}
                      </p>
                      <p className="text-xs text-amber-900">
                        {t.stockControl.branchRequiredDesc}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={openLocationModal}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#231812] hover:bg-[#F37021] text-white text-xs font-bold transition-colors shrink-0 self-start sm:self-center cursor-pointer"
              >
                {activeBranch ? t.location.changeBranchBtn : t.location.selectBranchBtn}
              </button>
            </div>

            {!stockCheck.isValid && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 flex items-start gap-3 text-xs">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1">
                  <p className="font-bold">{t.stockControl.stockAdjustedNotice}</p>
                  <ul className="space-y-1 text-[11px]">
                    {stockCheck.issues.map((issue) => (
                      <li
                        key={issue.productId}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          <strong>{issue.productName}</strong>:{' '}
                          {issue.reason === 'STALE_PRODUCT'
                            ? t.stockControl.staleProductNotice
                            : issue.reason === 'OUT_OF_STOCK'
                            ? t.stockControl.outOfStockAtBranch
                            : `${t.stockControl.onlyRemainingPrefix} ${issue.availableQty} ${t.stockControl.atBranchConnector} ${activeBranchDisplayName}`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            issue.reason === 'EXCEEDS_STOCK'
                              ? updateQuantity(issue.productId, issue.availableQty)
                              : removeItem(issue.productId)
                          }
                          className="font-bold underline text-red-700 hover:text-red-900 shrink-0 cursor-pointer"
                        >
                          {issue.reason === 'STALE_PRODUCT'
                            ? t.stockControl.removeStaleBtn
                            : issue.reason === 'OUT_OF_STOCK'
                            ? t.stockControl.removeOutOfStockBtn
                            : t.stockControl.fixQuantityBtn}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {isMixed && (
              <div className="bg-cyan-50/90 border border-cyan-200 rounded-2xl p-4 flex items-start gap-3">
                <Snowflake className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
                <div className="text-xs text-cyan-950 space-y-1">
                  <span className="font-bold block">{t.checkoutPage.mixedTitle}</span>
                  <p className="leading-relaxed text-cyan-900">{t.checkoutPage.mixedDesc}</p>
                </div>
              </div>
            )}

            {serverError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex items-start gap-2.5 text-xs font-medium">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-8 shadow-xs space-y-6">
              {/* Delivery Types (EXPRESS_NOW / SCHEDULED / PICKUP) */}
              <div className="space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                  {t.checkoutPage.receiveMethodHeading}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {deliveryOptions.map((opt) => {
                    const isSelected = deliveryType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDeliveryType(opt.id)}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'border-[#F37021] bg-orange-50/50'
                            : 'border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={isSelected ? 'text-[#F37021]' : 'text-stone-400'}>
                            {opt.icon}
                          </span>
                          <span className="text-xs font-bold text-[#231812]">{opt.title}</span>
                        </div>
                        <span className="text-[11px] text-stone-500 leading-snug">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved Address Book Quick Selector */}
              {mounted && isAuthenticated && savedAddresses.length > 0 && (
                <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#231812] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{t.addressBookPage.chooseSavedAddress}</span>
                    </span>
                    <Link
                      href="/account/addresses"
                      className="text-[11px] font-bold text-[#F37021] hover:underline"
                    >
                      {t.addressBookPage.manageAddressesLink}
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setValue('recipientName', addr.recipientName);
                          setValue('phone', addr.phone);
                          setValue('address', addr.address);
                        }}
                        className="rounded-xl border border-stone-200 bg-white hover:border-[#F37021] px-3 py-1.5 text-left text-xs transition cursor-pointer"
                      >
                        <span className="font-bold text-[#231812]">
                          {addr.label ? `${addr.label} • ` : ''}
                          {addr.recipientName}
                        </span>
                        {addr.isDefault && (
                          <span className="ml-1.5 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-[#F37021]">
                            {t.addressBookPage.defaultBadge}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Customer Inputs (React Hook Form + customerEmail) */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-700">
                      {t.checkoutPage.fullNameLabel}
                    </label>
                    <input
                      type="text"
                      {...register('recipientName')}
                      placeholder={t.checkoutPage.fullNamePlaceholder}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#FAF7F2] text-sm focus:outline-none ${
                        errors.recipientName
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-stone-200 focus:border-[#F37021]'
                      }`}
                    />
                    {errors.recipientName && (
                      <p className="text-[11px] text-red-600 font-medium">
                        {errors.recipientName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-700">
                      {t.checkoutPage.phoneInputLabel}
                    </label>
                    <input
                      type="tel"
                      {...register('phone')}
                      placeholder="09xx xxx xxx"
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#FAF7F2] text-sm focus:outline-none ${
                        errors.phone
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-stone-200 focus:border-[#F37021]'
                      }`}
                    />
                    {errors.phone && (
                      <p className="text-[11px] text-red-600 font-medium">{errors.phone.message}</p>
                    )}
                  </div>
                </div>

                {/* Order Confirmation Email (customerEmail) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>{t.checkoutFlow.customerEmailLabel}</span>
                  </label>
                  <input
                    type="email"
                    {...register('customerEmail')}
                    placeholder={t.checkoutFlow.customerEmailPlaceholder}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#FAF7F2] text-sm focus:outline-none ${
                      errors.customerEmail
                        ? 'border-red-400 focus:border-red-500'
                        : 'border-stone-200 focus:border-[#F37021]'
                    }`}
                  />
                  <p className="text-[11px] text-stone-500">{t.checkoutFlow.customerEmailHint}</p>
                  {errors.customerEmail && (
                    <p className="text-[11px] text-red-600 font-medium">
                      {errors.customerEmail.message}
                    </p>
                  )}
                </div>

                {deliveryType !== 'PICKUP' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-stone-700">
                      {t.checkoutPage.addressLabel}
                    </label>
                    <input
                      type="text"
                      {...register('address')}
                      placeholder={t.checkoutPage.addressPlaceholder}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#FAF7F2] text-sm focus:outline-none ${
                        errors.address
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-stone-200 focus:border-[#F37021]'
                      }`}
                    />
                    {errors.address && (
                      <p className="text-[11px] text-red-600 font-medium">
                        {errors.address.message}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-700">
                    {t.checkoutPage.noteLabel}
                  </label>
                  <textarea
                    rows={2}
                    {...register('note')}
                    placeholder={t.checkoutPage.notePlaceholder}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#F37021]"
                  />
                </div>
              </div>

              {/* Payment Methods — Strictly 2 Methods: COD & BANK_TRANSFER */}
              <div className="pt-2 border-t border-stone-100 space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                  {t.checkoutPage.paymentMethodLabel}
                </label>
                <div
                  className={`grid grid-cols-1 gap-3 ${
                    paymentOptions.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  }`}
                >
                  {paymentOptions.map((pm) => {
                    const isSelected = effectivePaymentMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'border-[#F37021] bg-orange-50/40 shadow-2xs'
                            : 'border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 ${
                            isSelected ? 'text-[#F37021]' : 'text-stone-400'
                          }`}
                        >
                          {pm.icon}
                        </span>
                        <div>
                          <span className="text-xs font-bold text-[#231812] block">{pm.title}</span>
                          <span className="text-[11px] text-stone-500 leading-snug block mt-0.5">
                            {pm.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* payOS Auto Transfer Preparation Notice */}
                {effectivePaymentMethod === 'PAYOS' && (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4 space-y-1.5 text-xs text-[#231812]">
                    <p className="font-semibold flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-[#F37021]" />
                      <span>{t.payos.optionTitle}</span>
                    </p>
                    <p className="text-[11px] text-stone-700 leading-relaxed">
                      {t.payos.prepNotice}
                    </p>
                  </div>
                )}

                {/* VietQR Dynamic Preparation Notice (manual fallback when payOS inactive) */}
                {effectivePaymentMethod === 'VIETQR' && (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4 space-y-1.5 text-xs text-[#231812]">
                    <p className="font-bold flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-[#F37021]" />
                      <span>
                        {t.vietQr.optionTitle}
                        {branchQrAvailability?.bankName || branchQrAvailability?.bankCode
                          ? ` — ${branchQrAvailability.bankName || branchQrAvailability.bankCode}`
                          : ''}
                      </span>
                    </p>
                    <p className="text-[11px] text-stone-700 leading-relaxed">
                      {t.vietQr.prepNotice}
                    </p>
                  </div>
                )}

                {/* Bank Transfer Preparation Box */}
                {effectivePaymentMethod === 'BANK_TRANSFER' && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2 text-xs">
                    <p className="font-bold text-[#231812] flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#F37021]" />
                      <span>{t.checkoutFlow.bankBoxTitle}</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-stone-700">
                      <p>
                        <span className="text-stone-500">{t.checkoutFlow.bankNameLabel}</span>{' '}
                        <strong>{t.checkoutFlow.bankNameValue}</strong>
                      </p>
                      <p>
                        <span className="text-stone-500">{t.checkoutFlow.bankAccountLabel}</span>{' '}
                        <strong className="font-mono text-[#231812]">
                          {t.checkoutFlow.bankAccountValue}
                        </strong>
                      </p>
                      <p className="sm:col-span-2">
                        <span className="text-stone-500">{t.checkoutFlow.bankHolderLabel}</span>{' '}
                        <strong>{t.checkoutFlow.bankHolderValue}</strong>
                      </p>
                      <p className="sm:col-span-2">
                        <span className="text-stone-500">{t.checkoutFlow.bankMemoLabel}</span>{' '}
                        <strong className="font-mono text-[#F37021]">
                          {t.checkoutFlow.bankMemoPlaceholder}
                        </strong>
                      </p>
                    </div>
                    <p className="text-[11px] text-amber-900 pt-1 border-t border-amber-200/80 leading-relaxed">
                      {t.checkoutFlow.bankStatusNote}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="w-full py-4 px-6 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] disabled:bg-stone-300 disabled:text-stone-500 text-white font-bold text-base shadow-lg shadow-[#F37021]/25 transition-all cursor-pointer disabled:cursor-not-allowed lg:hidden flex items-center justify-center gap-2"
            >
              {(createOrderMutation.isPending || isVerifyingStock) && (
                <Loader2 className="w-4 h-4 animate-spin" />
              )}
              <span>
                {createOrderMutation.isPending || isVerifyingStock
                  ? t.checkoutPage.submittingBtn
                  : `${t.checkoutPage.confirmBtn} (${formatVND(displayTotal, locale)})`}
              </span>
            </button>
          </form>

          {/* RIGHT: Order Summary Sticky with Branch Stock Verification */}
          <div className="lg:col-span-5 min-w-0">
            <div className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-7 shadow-xs space-y-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3.5">
                <h2 className="font-display text-lg font-bold text-[#231812]">
                  {t.checkoutPage.summaryHeading} ({safeItems.length} {t.cart.itemsUnit})
                </h2>
                {isLoadingBranchStock && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                    <Loader2 className="w-3 h-3 animate-spin text-[#F37021]" />
                    <span>{t.checkoutFlow.checkingBranchStock}</span>
                  </span>
                )}
              </div>

              <div className="space-y-3.5 max-h-96 overflow-y-auto pr-1">
                {safeItems.map((item) => {
                  const badge = getStorageBadge(item.storageType, locale);
                  const img = item.image || BRAND_ASSETS.heroImage;
                  const itemName = getLocalizedProductName(item, locale);
                  const stockInfo =
                    snapshotHasCatalog && branchAvailabilitySnapshot
                      ? resolveProductStockFromSnapshot(
                          branchAvailabilitySnapshot,
                          item.productId
                        )
                      : null;
                  const isStale = Boolean(stockInfo && !stockInfo.exists);
                  const knownMax =
                    stockInfo && stockInfo.exists ? stockInfo.availableQty : null;
                  const isOut = Boolean(
                    stockInfo && stockInfo.exists && stockInfo.availableQty <= 0
                  );
                  const exceeds =
                    knownMax !== null && knownMax > 0 && item.quantity > knownMax;
                  const itemPricing = resolveCartItemPricing(item, activeUserRole);

                  return (
                    <div
                      key={item.productId}
                      className="space-y-2 pb-3 border-b border-stone-100 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={img}
                          alt={itemName}
                          className="w-14 h-14 rounded-xl object-cover border border-stone-200 shrink-0 bg-stone-50"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-[#231812] truncate">{itemName}</p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badge.className}`}
                            >
                              {badge.shortLabel}
                            </span>
                            {knownMax !== null && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  isOut
                                    ? 'bg-red-50 text-red-700'
                                    : knownMax <= 5
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {isOut
                                  ? t.stockControl.outOfStock
                                  : `${t.stockControl.availablePrefix} ${knownMax}`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="text-right">
                            <span className="text-xs font-bold text-[#231812] tabular-nums block">
                              {formatVND(itemPricing.displayPrice * item.quantity, locale)}
                            </span>
                            {itemPricing.isWholesale && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-extrabold uppercase">
                                {t.b2bRevenue.wholesaleBadge}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center border border-stone-200 rounded-lg bg-[#FAF7F2] overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                handleSummaryQtyChange(item.productId, item.quantity - 1)
                              }
                              aria-label="Decrease quantity"
                              className="w-8 h-8 flex items-center justify-center hover:bg-stone-200 text-stone-700 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center font-bold text-xs text-[#231812]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={
                                isStale ||
                                isOut ||
                                (knownMax !== null && item.quantity >= knownMax)
                              }
                              onClick={() =>
                                handleSummaryQtyChange(item.productId, item.quantity + 1)
                              }
                              aria-label="Increase quantity"
                              className="w-8 h-8 flex items-center justify-center hover:bg-stone-200 disabled:opacity-40 text-stone-700 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {(isStale || isOut || exceeds) && (
                        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] text-red-700 flex items-center justify-between gap-2">
                          <span className="font-semibold">
                            {isStale
                              ? t.stockControl.staleProductNotice
                              : isOut
                              ? t.stockControl.outOfStockAtBranch
                              : `${t.stockControl.onlyRemainingPrefix} ${knownMax} ${t.stockControl.atBranchConnector} ${activeBranchDisplayName}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              isStale || isOut
                                ? removeItem(item.productId)
                                : updateQuantity(item.productId, knownMax!)
                            }
                            className="font-bold underline shrink-0 cursor-pointer"
                          >
                            {isStale
                              ? t.stockControl.removeStaleBtn
                              : isOut
                              ? t.stockControl.removeOutOfStockBtn
                              : t.stockControl.fixQuantityBtn}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {quoteErrorMessage && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 font-medium">
                  {quoteErrorMessage}
                </div>
              )}

              {priceChangedFromCart && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 font-medium">
                  {locale === 'en'
                    ? 'Cart prices have been updated to match current FEFO batch pricing at the selected branch.'
                    : 'Giá sản phẩm đã được cập nhật theo lô hàng hiện tại tại chi nhánh đang chọn.'}
                </div>
              )}

              <div className="pt-4 border-t border-stone-200 space-y-2 text-xs">
                {orderQuote && nearExpiryDiscountTotal > 0 && (
                  <>
                    <div className="flex justify-between text-stone-600">
                      <span>{locale === 'en' ? 'Original subtotal' : 'Tạm tính giá gốc'}</span>
                      <span className="line-through text-stone-400 tabular-nums">
                        {formatVND(orderQuote.originalSubtotal, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-amber-800">
                      <span>{locale === 'en' ? 'Near-expiry discount' : 'Giảm giá lô cận date'}</span>
                      <span className="font-semibold tabular-nums">
                        -{formatVND(nearExpiryDiscountTotal, locale)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-stone-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t.checkoutPage.subtotalBread}</span>
                    {isQuoting && <Loader2 className="w-3 h-3 animate-spin text-orange-600" />}
                  </span>
                  <span className="font-bold text-[#231812] tabular-nums">{formatVND(subtotal, locale)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>{t.checkoutPage.shippingFee}</span>
                  <span className="font-bold text-[#231812]">
                    {deliveryType === 'PICKUP'
                      ? t.checkoutPage.freePickup
                      : formatVND(shippingFee, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-black text-[#231812] pt-3 border-t border-stone-200">
                  <span>{t.checkoutPage.grandTotal}</span>
                  <span className="text-[#F37021]">{formatVND(displayTotal, locale)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={isSubmitDisabled}
                onClick={(e) => {
                  const form = e.currentTarget.closest('.grid')?.querySelector('form');
                  form?.requestSubmit();
                }}
                className="hidden lg:flex w-full py-3.5 px-6 rounded-2xl bg-[#F37021] hover:bg-[#D95D14] disabled:bg-stone-300 disabled:text-stone-500 text-white font-bold text-sm shadow-lg shadow-[#F37021]/25 disabled:shadow-none transition-all items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {createOrderMutation.isPending || isVerifyingStock ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.checkoutPage.submittingBtn}</span>
                  </>
                ) : (
                  <>
                    <span>{t.checkoutPage.confirmBtn}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
