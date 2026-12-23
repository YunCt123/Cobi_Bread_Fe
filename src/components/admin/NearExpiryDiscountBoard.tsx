'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Percent,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { branchesApi, nearExpiryDiscountApi } from '@/services';
import { useAuthStore } from '@/stores/auth.store';
import { useAdminScopeStore } from '@/stores/adminScope.store';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  BranchSelect,
  EmptyState,
  IconActionButton,
  PortalPageHeader,
} from '@/components/common';
import { cn } from '@/utils/cn';
import { getApiErrorMessage } from '@/utils/error';
import {
  MAX_DISCOUNT_PERCENT,
  MAX_HOURS_BEFORE_EXPIRY,
  MIN_DISCOUNT_PERCENT,
  MIN_HOURS_BEFORE_EXPIRY,
  simulateNearExpiryDiscount,
  sortNearExpiryRulesDesc,
  validateNearExpiryRules,
  type EditableNearExpiryRule,
} from '@/utils/nearExpiryDiscount';
import type { Branch } from '@/types';
import type { NearExpiryDiscountConfig } from '@/types/nearExpiry';

export interface NearExpiryDiscountBoardProps {
  mode: 'ADMIN' | 'MANAGER';
}

function PillSwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200',
        checked ? 'bg-emerald-600' : 'bg-stone-300'
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        )}
      />
    </span>
  );
}

function toEditableRules(config?: NearExpiryDiscountConfig): EditableNearExpiryRule[] {
  if (!config?.rules) return [];
  return sortNearExpiryRulesDesc(
    config.rules.map((r, idx) => ({
      key: r.id || `rule-${r.hoursBeforeExpiry}-${idx}`,
      hoursBeforeExpiry: r.hoursBeforeExpiry,
      discountPercent: r.discountPercent,
      isActive: Boolean(r.isActive),
    }))
  );
}

function snapshotConfig(
  enabled: boolean,
  applyToB2b: boolean,
  rules: readonly EditableNearExpiryRule[]
): string {
  return JSON.stringify({
    enabled,
    applyToB2b,
    rules: sortNearExpiryRulesDesc(rules).map((r) => ({
      h: Number(r.hoursBeforeExpiry),
      p: Number(r.discountPercent),
      a: Boolean(r.isActive),
    })),
  });
}

export function NearExpiryDiscountBoard({ mode }: NearExpiryDiscountBoardProps) {
  const { locale } = useTranslation();
  const isEn = locale === 'en';
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const globalBranchId = useAdminScopeStore((s) => s.selectedBranchId);
  const setGlobalBranchId = useAdminScopeStore((s) => s.setSelectedBranchId);
  const nextKeyRef = useRef(1);
  const pendingFocusKeyRef = useRef<string | null>(null);
  const hoursInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const isAdmin = mode === 'ADMIN';

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getBranches(locale),
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
  });

  const activeBranchId = useMemo(() => {
    if (!isAdmin) return user?.branchId || '';
    if (globalBranchId && globalBranchId !== 'ALL') return globalBranchId;
    return branches[0]?.id || '';
  }, [isAdmin, user?.branchId, globalBranchId, branches]);

  const activeBranchObj = useMemo(
    () =>
      isAdmin
        ? branches.find((b) => b.id === activeBranchId) ?? null
        : user?.branch ?? null,
    [isAdmin, branches, activeBranchId, user?.branch]
  );

  const {
    data: serverConfig,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<NearExpiryDiscountConfig>({
    queryKey: ['near-expiry-discount-config', activeBranchId],
    queryFn: () => nearExpiryDiscountApi.getBranchConfig(activeBranchId),
    enabled: Boolean(activeBranchId),
  });

  // Draft keyed by `${activeBranchId}|${serverSnapshot}` avoids setState-in-effect
  const serverSnapshot = useMemo(() => {
    if (!serverConfig) return '';
    return snapshotConfig(
      serverConfig.programEnabled,
      serverConfig.applyToB2b,
      toEditableRules(serverConfig)
    );
  }, [serverConfig]);

  const draftBaseKey = `${activeBranchId}|${serverSnapshot}`;
  const [draftState, setDraftState] = useState<{
    base: string;
    programEnabled: boolean;
    applyToB2b: boolean;
    rules: EditableNearExpiryRule[];
  } | null>(null);

  const programEnabled =
    draftState && draftState.base === draftBaseKey
      ? draftState.programEnabled
      : Boolean(serverConfig?.programEnabled);
  const applyToB2b =
    draftState && draftState.base === draftBaseKey
      ? draftState.applyToB2b
      : Boolean(serverConfig?.applyToB2b);
  const rules = useMemo(
    () =>
      draftState && draftState.base === draftBaseKey
        ? draftState.rules
        : toEditableRules(serverConfig),
    [draftState, draftBaseKey, serverConfig]
  );

  const updateDraft = (patch: {
    programEnabled?: boolean;
    applyToB2b?: boolean;
    rules?: EditableNearExpiryRule[];
  }) => {
    setDraftState({
      base: draftBaseKey,
      programEnabled: patch.programEnabled ?? programEnabled,
      applyToB2b: patch.applyToB2b ?? applyToB2b,
      rules: patch.rules ?? rules,
    });
  };

  // Focus newly added tier's hours input after it renders
  useEffect(() => {
    const keyToFocus = pendingFocusKeyRef.current;
    if (!keyToFocus) return;
    const inputEl = hoursInputRefs.current.get(keyToFocus);
    if (inputEl) {
      inputEl.focus();
      inputEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      pendingFocusKeyRef.current = null;
    }
  }, [rules]);

  const currentSnapshot = useMemo(
    () => snapshotConfig(programEnabled, applyToB2b, rules),
    [programEnabled, applyToB2b, rules]
  );
  const isDirty = Boolean(serverConfig && currentSnapshot !== serverSnapshot);

  // Warn on leaving page with unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const validation = useMemo(() => validateNearExpiryRules(rules), [rules]);
  const sortedRules = useMemo(() => sortNearExpiryRulesDesc(rules), [rules]);

  const preview30h = useMemo(
    () => simulateNearExpiryDiscount(programEnabled, rules, 30),
    [programEnabled, rules]
  );
  const preview10h = useMemo(
    () => simulateNearExpiryDiscount(programEnabled, rules, 10),
    [programEnabled, rules]
  );

  const saveMutation = useMutation({
    mutationFn: () =>
      nearExpiryDiscountApi.replaceBranchConfig(activeBranchId, {
        programEnabled,
        applyToB2b,
        rules: sortedRules.map((r) => ({
          hoursBeforeExpiry: Number(r.hoursBeforeExpiry),
          discountPercent: Number(r.discountPercent),
          isActive: Boolean(r.isActive),
        })),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ['near-expiry-discount-config', activeBranchId],
        updated
      );
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setDraftState(null);
      toast.success(
        isEn
          ? 'Near-expiry discount configuration saved.'
          : 'Đã lưu cấu hình giảm giá lô cận date.'
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          isEn
            ? 'Unable to save discount configuration.'
            : 'Không thể lưu cấu hình giảm giá cận date.'
        )
      );
    },
  });

  useTrackGlobalLoading(saveMutation.isPending);

  const handleAddRule = () => {
    const newKey = `new-${nextKeyRef.current++}`;
    pendingFocusKeyRef.current = newKey;
    updateDraft({
      rules: [
        ...rules,
        {
          key: newKey,
          hoursBeforeExpiry: '',
          discountPercent: '',
          isActive: true,
        },
      ],
    });
  };

  const handleUpdateRule = (
    key: string,
    patch: Partial<EditableNearExpiryRule>
  ) => {
    updateDraft({
      rules: rules.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    });
  };

  const handleRemoveRule = (key: string) => {
    hoursInputRefs.current.delete(key);
    updateDraft({
      rules: rules.filter((r) => r.key !== key),
    });
  };

  const handleResetChanges = () => {
    setDraftState(null);
  };

  const handleSave = () => {
    if (!activeBranchId || !isDirty || !validation.valid || saveMutation.isPending) {
      return;
    }
    saveMutation.mutate();
  };

  const branchDisplayName = activeBranchObj
    ? getLocalizedBranchName(activeBranchObj, locale)
    : isEn
    ? 'assigned branch'
    : 'chi nhánh đang phụ trách';

  const formatPreviewSegment = (
    hoursLabel: string,
    result: { matchedHours: number | null; discountPercent: number }
  ) => {
    if (result.discountPercent > 0) {
      return isEn
        ? `${hoursLabel} → -${result.discountPercent}% (≤ ${result.matchedHours}h)`
        : `Còn ${hoursLabel} → giảm ${result.discountPercent}% (≤ ${result.matchedHours}h)`;
    }
    return isEn ? `${hoursLabel} → 0%` : `Còn ${hoursLabel} → không giảm`;
  };

  const canSave = isDirty && validation.valid && !saveMutation.isPending;

  return (
    <div className="space-y-4">
      <PortalPageHeader
        compact
        title={isEn ? 'Near-Expiry Discount' : 'Giảm Giá Lô Cận Date'}
        description={
          isAdmin
            ? isEn
              ? 'Automatic FEFO discount tiers by branch.'
              : 'Mốc tự động giảm giá cho lô hàng FEFO sắp hết hạn theo chi nhánh.'
            : isEn
            ? `Automatic FEFO discount tiers for ${branchDisplayName}.`
            : `Mốc tự động giảm giá lô hàng FEFO tại ${branchDisplayName}.`
        }
        icon={<Percent className="w-5 h-5" aria-hidden="true" />}
        rightSlot={
          <div className="flex w-full sm:w-auto items-center gap-2">
            {isAdmin && branches.length > 0 && (
              <div className="flex-1 sm:flex-none sm:w-56 min-w-0">
                <BranchSelect
                  branches={branches}
                  value={activeBranchId}
                  triggerClassName="min-h-[44px] sm:h-10 sm:min-h-[40px]"
                  onValueChange={(val) => {
                    if (isDirty) {
                      toast.warning(
                        isEn
                          ? 'Save or cancel unsaved changes before switching branch.'
                          : 'Vui lòng lưu hoặc hủy thay đổi trước khi đổi chi nhánh.'
                      );
                      return;
                    }
                    setGlobalBranchId(val || 'ALL');
                  }}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching || !activeBranchId}
              aria-label={isEn ? 'Reload configuration' : 'Tải lại cấu hình'}
              className="min-h-[44px] sm:h-10 sm:min-h-[40px] px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:border-orange-500 hover:text-orange-700 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={cn('w-3.5 h-3.5', isFetching && 'animate-spin')}
                aria-hidden="true"
              />
              <span>{isEn ? 'Reload' : 'Tải lại'}</span>
            </button>
          </div>
        }
      />

      {!activeBranchId ? (
        <EmptyState
          icon={<AlertTriangle className="w-7 h-7" aria-hidden="true" />}
          title={isEn ? 'No branch selected' : 'Chưa có chi nhánh khả dụng'}
          description={
            isEn
              ? 'Please assign or choose a branch to configure near-expiry discounts.'
              : 'Vui lòng chọn hoặc gán chi nhánh để cấu hình giảm giá lô cận date.'
          }
        />
      ) : isLoading ? (
        <div className="h-64 rounded-2xl bg-white border border-black/5 animate-pulse" />
      ) : isError ? (
        <EmptyState
          icon={<AlertTriangle className="w-7 h-7 text-red-600" aria-hidden="true" />}
          title={
            isEn ? 'Unable to load discount config' : 'Không thể tải cấu hình giảm giá'
          }
          description={
            isEn
              ? 'Please verify your connection and retry.'
              : 'Vui lòng kiểm tra kết nối tới máy chủ và thử lại.'
          }
          action={
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex min-h-[44px] sm:h-9 sm:min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-medium text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Retry' : 'Thử lại'}</span>
            </button>
          }
        />
      ) : (
        <section className="bg-white rounded-2xl border border-black/5 shadow-2xs overflow-hidden">
          {/* Program toggles — full clickable rows with pill switches */}
          <div className="divide-y divide-stone-100">
            <button
              type="button"
              role="switch"
              aria-checked={programEnabled}
              onClick={() => updateDraft({ programEnabled: !programEnabled })}
              className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-stone-50/70 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--foreground)]">
                  {isEn
                    ? 'Enable near-expiry discount program'
                    : 'Bật chương trình giảm giá cận date'}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {isEn
                    ? 'When off, storefront and POS show regular prices without discount badges.'
                    : 'Khi tắt, Storefront và POS hiển thị giá gốc và ẩn badge cận date.'}
                </p>
              </div>
              <div className="inline-flex items-center gap-2.5 shrink-0">
                <span
                  className={cn(
                    'hidden sm:inline text-xs font-medium',
                    programEnabled ? 'text-emerald-700' : 'text-stone-500'
                  )}
                >
                  {programEnabled
                    ? isEn
                      ? 'On'
                      : 'Đang bật'
                    : isEn
                    ? 'Off'
                    : 'Đang tắt'}
                </span>
                <PillSwitchTrack checked={programEnabled} />
              </div>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={applyToB2b}
              onClick={() => updateDraft({ applyToB2b: !applyToB2b })}
              className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-stone-50/70 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--foreground)]">
                  {isEn ? 'Apply to B2B accounts' : 'Áp dụng cho tài khoản B2B'}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {isEn
                    ? 'When on, B2B buyers get the lower of wholesale or near-expiry price (never stacked).'
                    : 'Khi bật, hệ thống lấy giá thấp hơn giữa giá sỉ B2B và giá cận date (không cộng dồn).'}
                </p>
              </div>
              <div className="inline-flex items-center gap-2.5 shrink-0">
                <span
                  className={cn(
                    'hidden sm:inline text-xs font-medium',
                    applyToB2b ? 'text-emerald-700' : 'text-stone-500'
                  )}
                >
                  {applyToB2b
                    ? isEn
                      ? 'On'
                      : 'Áp dụng'
                    : isEn
                    ? 'Off'
                    : 'Tắt'}
                </span>
                <PillSwitchTrack checked={applyToB2b} />
              </div>
            </button>
          </div>

          {/* Rules section */}
          <div className="border-t border-stone-200/70">
            <div className="px-4 sm:px-5 py-3 bg-stone-50/60 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="text-sm font-medium text-[var(--foreground)]">
                  {isEn ? 'Discount tiers' : 'Bảng mốc giảm giá'}
                </h2>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  {isEn
                    ? `Hours ${MIN_HOURS_BEFORE_EXPIRY}–${MAX_HOURS_BEFORE_EXPIRY} · Discount ${MIN_DISCOUNT_PERCENT}–${MAX_DISCOUNT_PERCENT}% · Sorted descending`
                    : `Giờ ${MIN_HOURS_BEFORE_EXPIRY}–${MAX_HOURS_BEFORE_EXPIRY} · Giảm ${MIN_DISCOUNT_PERCENT}–${MAX_DISCOUNT_PERCENT}% · Sắp xếp giờ giảm dần`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex min-h-[44px] sm:h-9 sm:min-h-[36px] items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 text-xs font-medium text-orange-800 hover:bg-orange-100 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Add tier' : 'Thêm mốc'}</span>
              </button>
            </div>

            {sortedRules.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-stone-500">
                {isEn
                  ? 'No tiers yet. Click "Add tier" to configure automatic discounts.'
                  : 'Chưa có mốc giảm giá nào. Bấm "Thêm mốc" để bắt đầu.'}
              </div>
            ) : (
              <div>
                {/* Desktop column headers */}
                <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px_56px] gap-3 px-5 py-2.5 bg-stone-50/40 border-b border-stone-100 text-[11px] font-medium uppercase tracking-wider text-stone-500">
                  <span>{isEn ? 'Below (hours)' : 'Còn dưới (giờ)'}</span>
                  <span>{isEn ? 'Discount (%)' : 'Giảm (%)'}</span>
                  <span>{isEn ? 'Status' : 'Trạng thái'}</span>
                  <span className="text-right">{isEn ? 'Delete' : 'Xóa'}</span>
                </div>

                <div className="divide-y divide-stone-100">
                  {sortedRules.map((rule) => {
                    const errMsg = validation.rowErrors[rule.key];
                    return (
                      <div
                        key={rule.key}
                        className={cn(
                          'px-4 sm:px-5 py-3 transition-colors',
                          errMsg ? 'bg-red-50/40' : 'hover:bg-stone-50/50'
                        )}
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px_56px] gap-3 items-center">
                          <label className="block min-w-0">
                            <span className="sm:hidden block text-[11px] text-stone-500 mb-1">
                              {isEn ? 'Below (hours)' : 'Còn dưới (giờ)'}
                            </span>
                            <div className="relative flex items-center">
                              <input
                                ref={(el) => {
                                  if (el) hoursInputRefs.current.set(rule.key, el);
                                  else hoursInputRefs.current.delete(rule.key);
                                }}
                                type="number"
                                inputMode="numeric"
                                min={MIN_HOURS_BEFORE_EXPIRY}
                                max={MAX_HOURS_BEFORE_EXPIRY}
                                step={1}
                                value={rule.hoursBeforeExpiry}
                                aria-label={
                                  isEn ? 'Hours before expiry' : 'Còn dưới (giờ)'
                                }
                                aria-invalid={Boolean(errMsg)}
                                onChange={(e) =>
                                  handleUpdateRule(rule.key, {
                                    hoursBeforeExpiry: e.target.value,
                                  })
                                }
                                className={cn(
                                  'w-full sm:w-32 min-h-[44px] sm:h-9 sm:min-h-[36px] pl-3 pr-8 rounded-xl border bg-white text-sm sm:text-xs font-medium tabular-nums focus:outline-none focus:border-orange-500',
                                  errMsg ? 'border-red-300' : 'border-stone-300'
                                )}
                              />
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute right-3 sm:left-[104px] sm:right-auto text-xs text-stone-400"
                              >
                                h
                              </span>
                            </div>
                          </label>

                          <label className="block min-w-0">
                            <span className="sm:hidden block text-[11px] text-stone-500 mb-1">
                              {isEn ? 'Discount (%)' : 'Giảm (%)'}
                            </span>
                            <div className="relative flex items-center">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={MIN_DISCOUNT_PERCENT}
                                max={MAX_DISCOUNT_PERCENT}
                                step={1}
                                value={rule.discountPercent}
                                aria-label={isEn ? 'Discount percent' : 'Giảm (%)'}
                                aria-invalid={Boolean(errMsg)}
                                onChange={(e) =>
                                  handleUpdateRule(rule.key, {
                                    discountPercent: e.target.value,
                                  })
                                }
                                className={cn(
                                  'w-full sm:w-28 min-h-[44px] sm:h-9 sm:min-h-[36px] pl-3 pr-8 rounded-xl border bg-white text-sm sm:text-xs font-medium tabular-nums focus:outline-none focus:border-orange-500',
                                  errMsg ? 'border-red-300' : 'border-stone-300'
                                )}
                              />
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute right-3 sm:left-[88px] sm:right-auto text-xs text-stone-400"
                              >
                                %
                              </span>
                            </div>
                          </label>

                          <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={rule.isActive}
                              aria-label={
                                isEn
                                  ? `Toggle tier ${rule.hoursBeforeExpiry || 'new'} hours`
                                  : `Bật hoặc tắt mốc ${rule.hoursBeforeExpiry || 'mới'} giờ`
                              }
                              onClick={() =>
                                handleUpdateRule(rule.key, {
                                  isActive: !rule.isActive,
                                })
                              }
                              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-2 rounded-lg px-1 cursor-pointer"
                            >
                              <PillSwitchTrack checked={rule.isActive} />
                              <span
                                className={cn(
                                  'text-xs font-medium',
                                  rule.isActive ? 'text-emerald-700' : 'text-stone-500'
                                )}
                              >
                                {rule.isActive
                                  ? isEn
                                    ? 'On'
                                    : 'Bật'
                                  : isEn
                                  ? 'Off'
                                  : 'Tắt'}
                              </span>
                            </button>

                            <div className="sm:hidden">
                              <IconActionButton
                                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                                label={
                                  isEn
                                    ? `Delete tier ${rule.hoursBeforeExpiry}h`
                                    : `Xóa mốc ${rule.hoursBeforeExpiry} giờ`
                                }
                                tone="danger"
                                className="min-h-[44px] min-w-[44px]"
                                onClick={() => handleRemoveRule(rule.key)}
                              />
                            </div>
                          </div>

                          <div className="hidden sm:flex justify-end">
                            <IconActionButton
                              icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                              label={
                                isEn
                                  ? `Delete tier ${rule.hoursBeforeExpiry}h`
                                  : `Xóa mốc ${rule.hoursBeforeExpiry} giờ`
                              }
                              tone="danger"
                              onClick={() => handleRemoveRule(rule.key)}
                            />
                          </div>
                        </div>

                        {errMsg && (
                          <p
                            role="alert"
                            className="mt-2 text-xs text-red-700 leading-snug"
                          >
                            {errMsg}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Compact single-line live preview */}
          <div className="border-t border-stone-100 bg-stone-50/70 px-4 sm:px-5 py-2.5 text-xs text-stone-600">
            <span className="font-medium text-stone-700 mr-1.5">
              {isEn ? 'Preview:' : 'Minh họa:'}
            </span>
            <span className="tabular-nums">
              {formatPreviewSegment('30h', preview30h)}
            </span>
            <span className="mx-2 text-stone-300" aria-hidden="true">
              ·
            </span>
            <span className="tabular-nums">
              {formatPreviewSegment('10h', preview10h)}
            </span>
          </div>

          {/* Footer actions */}
          <div className="border-t border-stone-100 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
            <p className="text-xs text-stone-500">
              {!validation.valid
                ? isEn
                  ? 'Fix highlighted errors before saving.'
                  : 'Vui lòng sửa các lỗi ở bảng mốc trước khi lưu.'
                : isDirty
                ? isEn
                  ? 'Unsaved changes.'
                  : 'Bạn có thay đổi chưa lưu.'
                : isEn
                ? 'Synced with server.'
                : 'Đang khớp với cấu hình máy chủ.'}
            </p>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={!isDirty || saveMutation.isPending}
                onClick={handleResetChanges}
                className="flex-1 sm:flex-none inline-flex min-h-[44px] sm:h-10 sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Cancel' : 'Hủy'}</span>
              </button>
              <button
                type="button"
                disabled={!canSave}
                onClick={handleSave}
                className="flex-1 sm:flex-none inline-flex min-h-[44px] sm:h-10 sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-medium text-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Save' : 'Lưu cấu hình'}</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default NearExpiryDiscountBoard;
