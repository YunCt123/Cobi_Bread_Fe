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
  RoleBadge,
  StatusBadge,
} from '@/components/common';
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
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const globalBranchId = useAdminScopeStore((s) => s.selectedBranchId);
  const setGlobalBranchId = useAdminScopeStore((s) => s.setSelectedBranchId);
  const nextKeyRef = useRef(1);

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
        locale === 'en'
          ? 'Near-expiry discount configuration saved.'
          : 'Đã lưu cấu hình giảm giá lô cận date.'
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Unable to save discount configuration.'
            : 'Không thể lưu cấu hình giảm giá cận date.'
        )
      );
    },
  });

  useTrackGlobalLoading(saveMutation.isPending);

  const handleAddRule = () => {
    const newKey = `new-${nextKeyRef.current++}`;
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
    updateDraft({
      rules: rules.filter((r) => r.key !== key),
    });
  };

  const handleResetChanges = () => {
    setDraftState(null);
  };

  const handleSave = () => {
    if (!activeBranchId || !validation.valid || saveMutation.isPending) return;
    saveMutation.mutate();
  };

  const branchDisplayName = activeBranchObj
    ? getLocalizedBranchName(activeBranchObj, locale)
    : locale === 'en'
    ? 'Assigned Branch'
    : 'Chi nhánh';

  return (
    <div className="space-y-5">
      <PortalPageHeader
        compact
        badge={locale === 'en' ? 'FEFO Dynamic Pricing' : 'Cấu Hình Giá FEFO'}
        badgeExtra={
          <div className="flex items-center gap-2 flex-wrap">
            <RoleBadge role={isAdmin ? 'ADMIN' : 'BRANCH_MANAGER'} compact hideIcon />
            {activeBranchId && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-semibold">
                {branchDisplayName}
              </span>
            )}
          </div>
        }
        title={
          locale === 'en'
            ? 'Near-Expiry Batch Discount'
            : 'Giảm Giá Lô Cận Date'
        }
        description={
          locale === 'en'
            ? 'Configure branch-level automatic discount tiers for FEFO batches approaching expiry.'
            : 'Thiết lập các mốc tự động giảm giá theo số giờ còn lại của lô hàng FEFO tại chi nhánh.'
        }
        icon={<Percent className="w-5 h-5" aria-hidden="true" />}
        rightSlot={
          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && branches.length > 0 && (
              <div className="w-56">
                <BranchSelect
                  branches={branches}
                  value={activeBranchId}
                  onValueChange={(val) => {
                    if (isDirty) {
                      toast.warning(
                        locale === 'en'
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
              className="h-10 px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-700 hover:border-orange-500 hover:text-orange-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{locale === 'en' ? 'Reload' : 'Tải lại'}</span>
            </button>
          </div>
        }
      />

      {!activeBranchId ? (
        <EmptyState
          icon={<AlertTriangle className="w-7 h-7" aria-hidden="true" />}
          title={
            locale === 'en' ? 'No branch selected' : 'Chưa có chi nhánh khả dụng'
          }
          description={
            locale === 'en'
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
            locale === 'en'
              ? 'Unable to load discount config'
              : 'Không thể tải cấu hình giảm giá'
          }
          description={
            locale === 'en'
              ? 'Please verify your connection and retry.'
              : 'Vui lòng kiểm tra kết nối tới BE hoặc thử lại.'
          }
          action={
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{locale === 'en' ? 'Retry' : 'Thử lại'}</span>
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Program switches */}
          <div className="bg-white rounded-2xl border border-black/5 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  {locale === 'en'
                    ? 'Enable near-expiry discount program'
                    : 'Bật chương trình giảm giá cận date'}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {locale === 'en'
                    ? 'When disabled, storefront and POS show regular prices with no near-expiry badge.'
                    : 'Khi tắt, Storefront và POS sẽ hiển thị giá gốc, ẩn toàn bộ badge giảm cận date.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={programEnabled}
                  onChange={(e) => updateDraft({ programEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-stone-300 text-orange-600 focus-visible:ring-orange-500/40"
                />
                <StatusBadge
                  variant="active"
                  value={programEnabled ? 'ACTIVE' : 'INACTIVE'}
                  label={
                    programEnabled
                      ? locale === 'en'
                        ? 'Enabled'
                        : 'Đang bật'
                      : locale === 'en'
                      ? 'Disabled'
                      : 'Đang tắt'
                  }
                />
              </label>
            </div>

            <div className="pt-4 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  {locale === 'en'
                    ? 'Apply to B2B accounts'
                    : 'Áp dụng cho tài khoản B2B'}
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  {locale === 'en'
                    ? 'When enabled, B2B buyers receive the LOWER price between wholesale and near-expiry retail discount (never stacked).'
                    : 'Mặc định tắt. Khi bật, hệ thống lấy mức giá THẤP HƠN giữa giá sỉ B2B và giá cận date (không cộng dồn).'}
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={applyToB2b}
                  onChange={(e) => updateDraft({ applyToB2b: e.target.checked })}
                  className="h-4 w-4 rounded border-stone-300 text-orange-600 focus-visible:ring-orange-500/40"
                />
                <span className="text-xs font-medium text-stone-700">
                  {applyToB2b
                    ? locale === 'en'
                      ? 'Applied'
                      : 'Đang áp dụng'
                    : locale === 'en'
                    ? 'Off'
                    : 'Không áp dụng'}
                </span>
              </label>
            </div>
          </div>

          {/* Rules table */}
          <div className="bg-white rounded-2xl border border-black/5 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--foreground)]">
                  {locale === 'en'
                    ? 'Discount tiers (sorted by remaining hours ↓)'
                    : 'Bảng mốc giảm giá (sắp xếp giờ giảm dần)'}
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {locale === 'en'
                    ? `Hours: integer ${MIN_HOURS_BEFORE_EXPIRY}–${MAX_HOURS_BEFORE_EXPIRY}. Discount: integer ${MIN_DISCOUNT_PERCENT}–${MAX_DISCOUNT_PERCENT}%. Nearer active tiers cannot discount less than farther ones.`
                    : `Giờ nguyên ${MIN_HOURS_BEFORE_EXPIRY}–${MAX_HOURS_BEFORE_EXPIRY}. Giảm nguyên ${MIN_DISCOUNT_PERCENT}–${MAX_DISCOUNT_PERCENT}%. Mốc gần hạn đang bật không giảm ít hơn mốc xa hạn.`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3.5 text-xs font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{locale === 'en' ? 'Add tier' : 'Thêm mốc'}</span>
              </button>
            </div>

            {sortedRules.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-600">
                {locale === 'en'
                  ? 'No discount tiers configured yet. Click "Add tier" to create one.'
                  : 'Chưa có mốc giảm giá nào. Bấm "Thêm mốc" để thiết lập.'}
              </div>
            ) : (
              <div className="portal-thin-scroll overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-600 border-b border-stone-200/70">
                    <tr>
                      <th className="px-5 py-3">
                        {locale === 'en' ? 'Below (hours)' : 'Còn lại dưới (giờ)'}
                      </th>
                      <th className="px-5 py-3">
                        {locale === 'en' ? 'Discount (%)' : 'Giảm (%)'}
                      </th>
                      <th className="px-5 py-3">
                        {locale === 'en' ? 'Status' : 'Trạng thái'}
                      </th>
                      <th className="px-5 py-3 text-right">
                        {locale === 'en' ? 'Delete' : 'Xóa'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {sortedRules.map((rule) => {
                      const errMsg = validation.rowErrors[rule.key];
                      return (
                        <React.Fragment key={rule.key}>
                          <tr className={errMsg ? 'bg-red-50/40' : 'hover:bg-stone-50/60'}>
                            <td className="px-5 py-3">
                              <input
                                type="number"
                                min={MIN_HOURS_BEFORE_EXPIRY}
                                max={MAX_HOURS_BEFORE_EXPIRY}
                                step={1}
                                value={rule.hoursBeforeExpiry}
                                aria-label={
                                  locale === 'en'
                                    ? 'Hours before expiry'
                                    : 'Còn lại dưới (giờ)'
                                }
                                onChange={(e) =>
                                  handleUpdateRule(rule.key, {
                                    hoursBeforeExpiry: e.target.value,
                                  })
                                }
                                className="w-28 h-9 px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-orange-500"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <input
                                type="number"
                                min={MIN_DISCOUNT_PERCENT}
                                max={MAX_DISCOUNT_PERCENT}
                                step={1}
                                value={rule.discountPercent}
                                aria-label={
                                  locale === 'en' ? 'Discount percent' : 'Giảm (%)'
                                }
                                onChange={(e) =>
                                  handleUpdateRule(rule.key, {
                                    discountPercent: e.target.value,
                                  })
                                }
                                className="w-24 h-9 px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-orange-500"
                              />
                            </td>
                            <td className="px-5 py-3">
                              <label className="inline-flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={rule.isActive}
                                  onChange={(e) =>
                                    handleUpdateRule(rule.key, {
                                      isActive: e.target.checked,
                                    })
                                  }
                                  className="h-4 w-4 rounded border-stone-300 text-orange-600"
                                />
                                <StatusBadge
                                  variant="active"
                                  value={rule.isActive ? 'ACTIVE' : 'INACTIVE'}
                                  label={
                                    rule.isActive
                                      ? locale === 'en'
                                        ? 'Active'
                                        : 'Đang bật'
                                      : locale === 'en'
                                      ? 'Paused'
                                      : 'Đang tắt'
                                  }
                                />
                              </label>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <IconActionButton
                                icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                                label={
                                  locale === 'en'
                                    ? `Delete tier ${rule.hoursBeforeExpiry}h`
                                    : `Xóa mốc ${rule.hoursBeforeExpiry} giờ`
                                }
                                tone="danger"
                                onClick={() => handleRemoveRule(rule.key)}
                              />
                            </td>
                          </tr>
                          {errMsg && (
                            <tr className="bg-red-50/40">
                              <td colSpan={4} className="px-5 pb-3 pt-0 text-xs text-red-700">
                                {errMsg}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Live simulation preview for 30h and 10h */}
            <div className="border-t border-stone-100 bg-stone-50/80 px-5 py-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                {locale === 'en'
                  ? 'Live preview (from current form values)'
                  : 'Ví dụ minh họa trực tiếp (theo cấu hình đang nhập)'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-stone-700">
                    {locale === 'en' ? 'Batch with 30h left:' : 'Lô còn lại 30 giờ:'}
                  </span>
                  <span className="font-semibold text-orange-700 tabular-nums">
                    {preview30h.discountPercent > 0
                      ? locale === 'en'
                        ? `-${preview30h.discountPercent}% (≤ ${preview30h.matchedHours}h tier)`
                        : `Giảm ${preview30h.discountPercent}% (mốc ≤ ${preview30h.matchedHours}h)`
                      : locale === 'en'
                      ? 'No discount (0%)'
                      : 'Không giảm (0%)'}
                  </span>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-stone-700">
                    {locale === 'en' ? 'Batch with 10h left:' : 'Lô còn lại 10 giờ:'}
                  </span>
                  <span className="font-semibold text-orange-700 tabular-nums">
                    {preview10h.discountPercent > 0
                      ? locale === 'en'
                        ? `-${preview10h.discountPercent}% (≤ ${preview10h.matchedHours}h tier)`
                        : `Giảm ${preview10h.discountPercent}% (mốc ≤ ${preview10h.matchedHours}h)`
                      : locale === 'en'
                      ? 'No discount (0%)'
                      : 'Không giảm (0%)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer actions */}
            <div className="border-t border-stone-100 px-5 py-4 flex flex-wrap items-center justify-between gap-3 bg-white">
              <p className="text-xs text-stone-600">
                {!validation.valid
                  ? locale === 'en'
                    ? 'Fix highlighted row errors before saving.'
                    : 'Vui lòng sửa các lỗi ở bảng mốc trước khi lưu.'
                  : isDirty
                  ? locale === 'en'
                    ? 'You have unsaved changes.'
                    : 'Bạn có thay đổi chưa lưu.'
                  : locale === 'en'
                  ? 'Configuration matches server.'
                  : 'Cấu hình đang khớp với máy chủ.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!isDirty || saveMutation.isPending}
                  onClick={handleResetChanges}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-45 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{locale === 'en' ? 'Cancel changes' : 'Hủy thay đổi'}</span>
                </button>
                <button
                  type="button"
                  disabled={!validation.valid || saveMutation.isPending}
                  onClick={handleSave}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-semibold text-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{locale === 'en' ? 'Save configuration' : 'Lưu cấu hình'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default NearExpiryDiscountBoard;
