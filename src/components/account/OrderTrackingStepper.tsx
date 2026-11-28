'use client';

import React from 'react';
import { CheckCircle2, ChefHat, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import type { OrderStatus } from '@/types/order';

interface OrderTrackingStepperProps {
  status: OrderStatus;
}

const STEP_INDEX_MAP: Record<Exclude<OrderStatus, 'CANCELLED'>, number> = {
  PENDING: 0,
  PAID: 0,
  CONFIRMED: 1,
  PROCESSING: 2,
  SHIPPING: 3,
  DELIVERED: 4,
};

export function OrderTrackingStepper({ status }: OrderTrackingStepperProps) {
  const { t } = useTranslation();

  if (status === 'CANCELLED') {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/80 p-3.5 flex items-center gap-3 text-xs">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
          <XCircle className="w-4 h-4" />
        </div>
        <div>
          <p className="font-bold text-red-800">{t.orderStepper.cancelledBannerTitle}</p>
          <p className="text-[11px] text-red-600 mt-0.5">{t.orderStepper.cancelledBannerDesc}</p>
        </div>
      </div>
    );
  }

  const currentIdx = STEP_INDEX_MAP[status] ?? 0;

  const steps = [
    { key: 'PENDING', label: t.orderStepper.stepPending, icon: Clock },
    { key: 'CONFIRMED', label: t.orderStepper.stepConfirmed, icon: CheckCircle2 },
    { key: 'PROCESSING', label: t.orderStepper.stepProcessing, icon: ChefHat },
    { key: 'SHIPPING', label: t.orderStepper.stepShipping, icon: Truck },
    { key: 'DELIVERED', label: t.orderStepper.stepDelivered, icon: PackageCheck },
  ];

  return (
    <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2]/60 p-3.5">
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {steps.map((step, idx) => {
          const IconComponent = step.icon;
          const isCompleted = idx <= currentIdx;
          const isCurrent = idx === currentIdx;

          return (
            <div
              key={step.key}
              className={`flex flex-col items-center text-center rounded-xl p-2 border transition ${
                isCurrent
                  ? 'bg-white border-[#F37021] text-[#231812] shadow-2xs'
                  : isCompleted
                  ? 'bg-orange-50/70 border-orange-200 text-[#231812]'
                  : 'bg-white/60 border-stone-200/70 text-stone-400'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center mb-1 ${
                  isCurrent
                    ? 'bg-[#F37021] text-white'
                    : isCompleted
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-100 text-stone-400'
                }`}
              >
                <IconComponent className="w-3.5 h-3.5" />
              </div>
              <span className="text-[10px] sm:text-[11px] font-bold leading-tight line-clamp-1">
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default OrderTrackingStepper;
