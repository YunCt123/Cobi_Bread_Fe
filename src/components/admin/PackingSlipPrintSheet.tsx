'use client';

import React from 'react';
import { formatCurrencyVND, formatDateTime, formatNumber } from '@/utils/format';
import {
  formatOrderShippingFee,
  getOrderMoneyBreakdown,
} from '@/utils/orderBreakdown';
import { getLocalizedBranchName, getLocalizedProductName, useTranslation } from '@/i18n';
import type { Order, OrderPackingSlip } from '@/types';

interface PackingSlipPrintSheetProps {
  order: Order;
  slip?: OrderPackingSlip | null;
}

export function PackingSlipPrintSheet({ order, slip }: PackingSlipPrintSheetProps) {
  const { t, locale } = useTranslation();

  const items = slip?.items && slip.items.length > 0 ? slip.items : order.items || [];
  const branch = slip?.branch || order.branch;
  const shippingAddress = slip?.shippingAddress || order.shippingAddress;
  const customerName =
    slip?.customerName ||
    order.customerName ||
    shippingAddress?.recipientName ||
    order.user?.fullName ||
    '-';
  const customerPhone =
    slip?.customerPhone ||
    order.customerPhone ||
    shippingAddress?.phone ||
    order.user?.phone ||
    '-';
  const orderCode = slip?.orderCode || order.orderCode;
  const createdAt = slip?.createdAt || order.createdAt;
  const totalItems =
    slip?.totalItems ?? items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const note = slip?.note ?? order.note;
  const deliveryType = slip?.deliveryType ?? order.deliveryType;
  const paymentMethod = slip?.paymentMethod ?? order.paymentMethod;
  const paymentStatus = slip?.paymentStatus ?? order.paymentStatus;
  const printedAt = slip?.printedAt || new Date().toISOString();
  const moneyBreakdown = getOrderMoneyBreakdown({
    items,
    subtotal: slip?.subtotal ?? order.subtotal,
    shippingFee: slip?.shippingFee ?? order.shippingFee,
    discountAmount: slip?.discountAmount ?? order.discountAmount,
    totalAmount: slip?.totalAmount ?? order.totalAmount,
  });

  const deliveryLabel =
    deliveryType === 'EXPRESS_NOW'
      ? t.checkoutPage.expressDeliveryName
      : deliveryType === 'SCHEDULED'
      ? t.checkoutPage.scheduledDeliveryName
      : t.checkoutPage.pickupMethodName;

  const storageLabel = (st?: string) => {
    if (st === 'FROZEN') return locale === 'en' ? 'Frozen -18°C' : 'Đông lạnh -18°C';
    if (st === 'AMBIENT') return locale === 'en' ? 'Ambient' : 'Thường';
    return locale === 'en' ? 'Fresh 0-10°C' : 'Tươi 0-10°C';
  };

  return (
    <div
      id="cobi-packing-slip-sheet"
      aria-hidden="true"
      className="hidden bg-white text-black font-sans text-[12px] leading-snug"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-black pb-3">
          <div>
            <p className="text-[11px] font-bold tracking-widest uppercase text-stone-700">
              {t.packingSlip.subtitle}
            </p>
            <h1 className="text-xl font-black tracking-tight mt-0.5">
              {t.packingSlip.title}
            </h1>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-stone-600">
              {t.packingSlip.orderCodeLabel}
            </p>
            <p className="text-lg font-mono font-black">{orderCode}</p>
            <p className="text-[10px] text-stone-600">
              {t.packingSlip.createdAtLabel}: {formatDateTime(createdAt, locale)}
            </p>
          </div>
        </div>

        {/* Branch & Customer Info Grid */}
        <div className="grid grid-cols-2 gap-4 border border-stone-400 rounded-lg p-3">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-600">
              {t.packingSlip.branchLabel}
            </p>
            <p className="font-bold text-[13px]">
              {branch ? getLocalizedBranchName(branch, locale) : 'Cobi Bread'}
            </p>
            {branch?.address && <p className="text-[11px] text-stone-700">{branch.address}</p>}
            {branch?.phone && (
              <p className="text-[11px] font-mono text-stone-700">
                {t.packingSlip.phoneLabel}: {branch.phone}
              </p>
            )}
          </div>

          <div className="space-y-1 border-l border-stone-300 pl-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-600">
              {t.packingSlip.customerLabel}
            </p>
            <p className="font-bold text-[13px]">{customerName}</p>
            <p className="text-[11px] font-mono">
              {t.packingSlip.phoneLabel}: {customerPhone}
            </p>
            {shippingAddress?.address && (
              <p className="text-[11px] text-stone-700">
                {t.packingSlip.addressLabel}: {shippingAddress.address}
              </p>
            )}
            <p className="text-[11px] text-stone-700">
              {t.packingSlip.deliveryLabel}: <strong>{deliveryLabel}</strong> •{' '}
              {t.packingSlip.paymentLabel}:{' '}
              <strong>
                {paymentMethod} ({paymentStatus})
              </strong>
            </p>
          </div>
        </div>

        {/* Items Table */}
        <table className="w-full border-collapse border border-stone-400 text-[11px]">
          <thead>
            <tr className="bg-stone-100 border-b border-stone-400 text-left">
              <th className="py-2 px-2 border-r border-stone-300 w-9 text-center">
                {t.packingSlip.colIndex}
              </th>
              <th className="py-2 px-2.5 border-r border-stone-300">
                {t.packingSlip.colProduct}
              </th>
              <th className="py-2 px-2 border-r border-stone-300">
                {t.packingSlip.colStorage}
              </th>
              <th className="py-2 px-2 border-r border-stone-300">
                {t.packingSlip.colBatch}
              </th>
              <th className="py-2 px-2 border-r border-stone-300 text-center w-12">
                {t.packingSlip.colQty}
              </th>
              <th className="py-2 px-2 text-center w-12">{t.packingSlip.colCheck}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const name = item.product
                ? getLocalizedProductName(item.product, locale)
                : item.productId;
              return (
                <tr key={item.id || `${item.productId}-${idx}`} className="border-b border-stone-300">
                  <td className="py-2 px-2 border-r border-stone-300 text-center font-mono">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-2.5 border-r border-stone-300">
                    <p className="font-bold">{name}</p>
                    {item.product?.sku && (
                      <p className="font-mono text-[10px] text-stone-600">
                        SKU: {item.product.sku}
                      </p>
                    )}
                  </td>
                  <td className="py-2 px-2 border-r border-stone-300 whitespace-nowrap">
                    <p>{storageLabel(item.product?.storageType)}</p>
                    {item.product?.netWeightG ? (
                      <p className="font-mono text-[10px] text-stone-600">
                        {item.product.netWeightG}g
                      </p>
                    ) : null}
                  </td>
                  <td className="py-2 px-2 border-r border-stone-300 whitespace-nowrap">
                    {item.batch ? (
                      <>
                        <p className="font-mono font-bold">{item.batch.batchCode}</p>
                        <p className="text-[10px] text-stone-600">
                          HSD: {formatDateTime(item.batch.expiresAt, locale)}
                        </p>
                      </>
                    ) : (
                      <span className="text-stone-500">—</span>
                    )}
                  </td>
                  <td className="py-2 px-2 border-r border-stone-300 text-center font-black text-[13px] tabular-nums">
                    {formatNumber(item.quantity)}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <span className="inline-block w-4 h-4 border border-black rounded-[2px]" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Note & Totals */}
        <div className="grid grid-cols-12 gap-4 items-start">
          <div className="col-span-7 border border-stone-300 rounded-lg p-2.5 min-h-[64px]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-600 mb-1">
              {t.packingSlip.noteLabel}
            </p>
            <p className="text-[11px]">{note?.trim() || '—'}</p>
          </div>

          <div className="col-span-5 border border-stone-400 rounded-lg p-2.5 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>{t.packingSlip.totalItemsLabel}:</span>
              <strong className="tabular-nums">{formatNumber(totalItems)}</strong>
            </div>
            <div className="flex justify-between">
              <span>{t.packingSlip.subtotalLabel}:</span>
              <strong className="tabular-nums">
                {formatCurrencyVND(moneyBreakdown.itemsSubtotal, locale)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>{t.checkoutPage.shippingFee}</span>
              <strong className="tabular-nums">
                {formatOrderShippingFee(
                  moneyBreakdown.shippingFee,
                  deliveryType,
                  locale
                )}
              </strong>
            </div>
            {moneyBreakdown.discount > 0 && (
              <div className="flex justify-between">
                <span>{locale === 'en' ? 'Discount:' : 'Giảm giá:'}</span>
                <strong className="tabular-nums">
                  -{formatCurrencyVND(moneyBreakdown.discount, locale)}
                </strong>
              </div>
            )}
            <div className="flex justify-between border-t border-stone-300 pt-1 text-[12px] font-black">
              <span>{t.packingSlip.totalLabel}:</span>
              <span className="tabular-nums">
                {formatCurrencyVND(moneyBreakdown.totalAmount, locale)}
              </span>
            </div>
          </div>
        </div>

        {/* Signature Blocks */}
        <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px]">
          <div className="space-y-12">
            <p className="font-bold uppercase">{t.packingSlip.preparedByLabel}</p>
            <p className="border-t border-dashed border-stone-400 pt-1 text-[10px] text-stone-500">
              {locale === 'en' ? '(Sign & full name)' : '(Ký và ghi rõ họ tên)'}
            </p>
          </div>
          <div className="space-y-12">
            <p className="font-bold uppercase">{t.packingSlip.deliveredByLabel}</p>
            <p className="border-t border-dashed border-stone-400 pt-1 text-[10px] text-stone-500">
              {locale === 'en' ? '(Sign & full name)' : '(Ký và ghi rõ họ tên)'}
            </p>
          </div>
        </div>

        <p className="text-[10px] text-stone-500 text-right pt-2 border-t border-stone-200">
          {t.packingSlip.printedAtLabel}: {formatDateTime(printedAt, locale)}
        </p>
      </div>
    </div>
  );
}

export default PackingSlipPrintSheet;
