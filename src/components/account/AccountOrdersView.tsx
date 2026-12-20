'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { ordersApi } from '@/services';
import type { Order, OrderStatus } from '@/types';
import { useAuthStore } from '@/stores/auth.store';
import { useCartStore } from '@/stores/cart.store';
import { useMounted } from '@/hooks/useMounted';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { formatCurrencyVND, formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import {
  formatOrderShippingFee,
  getOrderMoneyBreakdown,
} from '@/utils/orderBreakdown';
import { resolveOrderSource } from '@/utils/b2bPricing';
import { BRAND_ASSETS } from '@/data/cobi-content';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PortalModal } from '@/components/common/PortalModal';
import { EmptyState } from '@/components/common/EmptyState';
import { OrderListSkeleton } from '@/components/common/Skeletons';
import { VietQrPaymentPanel } from '@/components/storefront/VietQrPaymentPanel';
import { OrderTrackingStepper } from './OrderTrackingStepper';
import {
  useTranslation,
  getLocalizedBranchName,
  getLocalizedProductName,
} from '@/i18n';

const STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PAID: 'bg-sky-50 text-sky-800 border-sky-200',
  CONFIRMED: 'bg-blue-50 text-blue-800 border-blue-200',
  PROCESSING: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SHIPPING: 'bg-orange-50 text-orange-800 border-orange-200',
  DELIVERED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-red-50 text-red-700 border-red-200',
};

export function AccountOrdersView() {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const { reorderItems } = useCartStore();
  const { t, locale } = useTranslation();

  const mounted = useMounted();
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'PENDING' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED'
  >('ALL');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [vietQrModalOrder, setVietQrModalOrder] = useState<Order | null>(null);

  const payVnpayMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.createVnpayPayment(orderId),
    onMutate: (orderId) => setPayingOrderId(orderId),
    onSuccess: (res) => {
      if (res.paymentUrl && typeof window !== 'undefined') {
        window.location.href = res.paymentUrl;
      }
    },
    onError: (err: unknown) => {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 503) {
        toast.info(t.vnpay.gatewayNotConfiguredHint);
        return;
      }
      toast.error(getApiErrorMessage(err, t.vnpay.gatewayNotConfiguredHint));
    },
    onSettled: () => setPayingOrderId(null),
  });

  const {
    data: orders = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<Order[]>({
    queryKey: ['my-orders', locale],
    queryFn: () => ordersApi.getMyOrders(locale),
    enabled: Boolean(mounted && isAuthenticated),
  });

  useRealtimeEvent(
    REALTIME_EVENTS.ORDER_UPDATED,
    () => {
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      toast.info(t.realtime.orderStatusUpdatedToast);
    },
    { enabled: Boolean(mounted && isAuthenticated) }
  );

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => ordersApi.updateStatus(orderId, 'CANCELLED'),
    onSuccess: () => {
      setConfirmCancelId(null);
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      toast.success(t.ordersPage.cancelSuccessToast);
    },
    onError: (err: unknown) => {
      setConfirmCancelId(null);
      toast.error(getApiErrorMessage(err, t.ordersPage.cancelErrorToast));
    },
  });

  const visibleOrders = orders.filter((order) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'PENDING') return order.status === 'PENDING';
    if (statusFilter === 'DELIVERED') return order.status === 'DELIVERED';
    if (statusFilter === 'CANCELLED') return order.status === 'CANCELLED';
    return ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPING'].includes(order.status);
  });

  const getDeliveryLabel = (deliveryType: Order['deliveryType']) => {
    if (deliveryType === 'EXPRESS_NOW') return t.checkoutPage.expressDeliveryName;
    if (deliveryType === 'SCHEDULED') return t.checkoutPage.scheduledDeliveryName;
    return t.checkoutPage.pickupMethodName;
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(t.orderStepper.copyCodeToast);
    } catch {
      toast.success(t.orderStepper.copyCodeToast);
    }
  };

  const handleReorder = (order: Order) => {
    const added = reorderItems(order.items ?? []);
    if (added > 0) {
      toast.success(t.orderStepper.reorderSuccessToast);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Refresh Bar */}
      <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 sm:p-8 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#231812]">
            {t.ordersPage.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">{t.ordersPage.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-stone-100 hover:bg-stone-200 px-4 py-2.5 text-xs font-bold text-stone-700 transition cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`} />
          <span>{t.ordersPage.refreshBtn}</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'ALL' as const, label: t.ordersPage.filterAll },
          { id: 'PENDING' as const, label: t.ordersPage.filterPending },
          { id: 'ACTIVE' as const, label: t.ordersPage.filterConfirmed },
          { id: 'DELIVERED' as const, label: t.ordersPage.filterDelivered },
          { id: 'CANCELLED' as const, label: t.ordersPage.filterCancelled },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border ${
              statusFilter === tab.id
                ? 'bg-[#231812] text-white border-[#231812]'
                : 'bg-white text-stone-700 border-stone-200 hover:border-[#F37021] hover:text-[#F37021]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading / Error / Orders */}
      {!mounted || isLoading ? (
        <OrderListSkeleton count={3} />
      ) : isError ? (
        <div className="bg-white rounded-3xl border border-red-200 p-8 text-center text-xs text-red-700 space-y-3">
          <p>{t.ordersPage.errorLoading}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
          >
            {t.ordersPage.refreshBtn}
          </button>
        </div>
      ) : visibleOrders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title={t.ordersPage.emptyTitle}
          description={t.ordersPage.emptyDesc}
          action={
            <Link
              href="/products"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t.ordersPage.ctaShop}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {visibleOrders.map((order) => {
            const statusClass =
              STATUS_BADGE_CLASSES[order.status] ||
              'bg-stone-100 text-stone-700 border-stone-200';
            const statusLabel = t.ordersPage.statuses[order.status] || order.status;
            const breakdown = getOrderMoneyBreakdown(order);

            return (
              <div
                key={order.id}
                className="bg-white rounded-3xl border border-stone-200/80 p-6 shadow-2xs space-y-4"
              >
                {/* Top Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-stone-100">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#F37021] bg-orange-50 px-3 py-1 rounded-full border border-orange-200">
                      <span>
                        {t.ordersPage.orderCode}: {order.orderCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(order.orderCode)}
                        title={t.orderStepper.copyCodeTitle}
                        className="p-0.5 hover:text-[#231812] transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </span>
                    {resolveOrderSource(order) === 'B2B' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-extrabold">
                        <Briefcase className="w-3 h-3" />
                        <span>{t.b2bRevenue.b2bOrderBadge}</span>
                      </span>
                    )}
                    <span className="text-xs text-stone-500">
                      {formatDateTime(order.createdAt, locale)}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${statusClass}`}
                  >
                    {order.status === 'DELIVERED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : order.status === 'CANCELLED' ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>{statusLabel}</span>
                  </span>
                </div>

                {/* Visual Order Tracking Stepper */}
                <OrderTrackingStepper status={order.status} />

                {/* Order Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#FAF7F2] rounded-2xl p-3.5 border border-stone-200/60">
                  <div className="flex items-center gap-2 text-stone-700">
                    <MapPin className="w-4 h-4 text-[#F37021] shrink-0" />
                    <span className="shrink-0">{t.ordersPage.branchLabel}</span>
                    <strong className="text-[#231812] truncate">
                      {order.branch
                        ? getLocalizedBranchName(order.branch, locale)
                        : 'Cobi Bread'}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2 text-stone-700">
                    {order.deliveryType === 'PICKUP' ? (
                      <Store className="w-4 h-4 text-[#F37021] shrink-0" />
                    ) : (
                      <Truck className="w-4 h-4 text-[#F37021] shrink-0" />
                    )}
                    <span className="shrink-0">{t.ordersPage.methodLabel}</span>
                    <strong className="text-[#231812] truncate">
                      {getDeliveryLabel(order.deliveryType)}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2 text-stone-700">
                    <CreditCard className="w-4 h-4 text-[#F37021] shrink-0" />
                    <span className="shrink-0">{t.ordersPage.paymentLabel}</span>
                    <strong className="text-[#231812] truncate">
                      {order.paymentMethod} •{' '}
                      {order.paymentStatus === 'PAID'
                        ? t.ordersPage.paymentPaid
                        : t.ordersPage.paymentUnpaid}
                    </strong>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2.5">
                  {(order.items ?? []).map((item) => {
                    const rawImg = item.product?.images;
                    const itemImg = Array.isArray(rawImg)
                      ? rawImg[0]
                      : typeof rawImg === 'string' && rawImg
                      ? rawImg
                      : BRAND_ASSETS.heroImage;
                    const itemName = item.product
                      ? getLocalizedProductName(item.product, locale)
                      : item.productId;

                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={itemImg}
                            alt={itemName}
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0 aspect-square"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#231812] truncate">
                              {itemName}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="text-[11px] text-stone-600 font-medium">
                                x{item.quantity} • {formatCurrencyVND(item.unitPrice, locale)}
                              </span>
                              {item.batch?.batchCode && (
                                <span className="text-[10px] font-mono bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded border border-stone-200">
                                  {t.ordersPage.batchLabel} {item.batch.batchCode}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#231812] shrink-0 tabular-nums">
                          {formatCurrencyVND(item.unitPrice * item.quantity, locale)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Payment Breakdown */}
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-semibold">
                      {t.checkoutPage.subtotalBread}
                    </span>
                    <span className="font-bold text-[#231812] tabular-nums">
                      {formatCurrencyVND(breakdown.itemsSubtotal, locale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 font-semibold">
                      {t.checkoutPage.shippingFee}
                    </span>
                    <span className="font-bold text-[#231812] tabular-nums">
                      {formatOrderShippingFee(
                        breakdown.shippingFee,
                        order.deliveryType,
                        locale
                      )}
                    </span>
                  </div>
                  {breakdown.discount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-stone-500 font-semibold">
                        {locale === 'en' ? 'Discount' : 'Giảm giá'}
                      </span>
                      <span className="font-bold text-emerald-600 tabular-nums">
                        -{formatCurrencyVND(breakdown.discount, locale)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Footer Total + Reorder + Cancel Action */}
                <div className="pt-3.5 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-stone-600">
                      {t.ordersPage.totalPaid}
                    </span>
                    <span className="text-base font-black text-[#F37021] tabular-nums">
                      {formatCurrencyVND(order.totalAmount, locale)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* VietQR Open QR Modal button for unpaid VIETQR orders */}
                    {order.paymentMethod === 'VIETQR' &&
                      order.paymentStatus !== 'PAID' &&
                      order.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => setVietQrModalOrder(order)}
                          className="px-4 py-2 rounded-xl bg-[#F37021] hover:bg-[#D95D14] text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>{t.vietQr.openQrModalBtn}</span>
                        </button>
                      )}

                    {/* VNPAY Pay Now button for unpaid BANK_TRANSFER orders */}
                    {order.paymentMethod === 'BANK_TRANSFER' &&
                      order.paymentStatus !== 'PAID' &&
                      order.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          disabled={payingOrderId === order.id}
                          onClick={() => payVnpayMutation.mutate(order.id)}
                          className="px-4 py-2 rounded-xl bg-[#005BAA] hover:bg-[#004682] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          {payingOrderId === order.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CreditCard className="w-3.5 h-3.5" />
                          )}
                          <span>{t.vnpay.payNowBtn}</span>
                          <ExternalLink className="w-3 h-3 opacity-80" />
                        </button>
                      )}

                    {/* Buy Again Button */}
                    <button
                      type="button"
                      onClick={() => handleReorder(order)}
                      className="px-4 py-2 rounded-xl bg-[#231812] hover:bg-[#F37021] text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.orderStepper.reorderBtn}</span>
                    </button>

                    {/* Cancel Order Button (only when PENDING) */}
                    {order.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t.ordersPage.cancelOrderBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm Cancel Order Dialog */}
      <ConfirmDialog
        open={Boolean(confirmCancelId)}
        title={t.orderStepper.cancelConfirmTitle}
        description={t.orderStepper.cancelConfirmDesc}
        confirmLabel={t.ordersPage.cancelOrderBtn}
        isPending={cancelMutation.isPending}
        onConfirm={() => {
          if (confirmCancelId) {
            cancelMutation.mutate(confirmCancelId);
          }
        }}
        onCancel={() => setConfirmCancelId(null)}
      />

      {/* VietQR Modal for continuing payment from My Orders */}
      <PortalModal
        open={Boolean(vietQrModalOrder)}
        onOpenChange={(open) => {
          if (!open) setVietQrModalOrder(null);
        }}
        title={t.vietQr.panelTitle}
        description={vietQrModalOrder?.orderCode}
        icon={<QrCode className="w-4 h-4" />}
        maxWidth="lg"
      >
        {vietQrModalOrder ? <VietQrPaymentPanel order={vietQrModalOrder} /> : null}
      </PortalModal>
    </div>
  );
}

export default AccountOrdersView;
