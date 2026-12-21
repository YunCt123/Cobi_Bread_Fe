'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Mail, Phone, Search, Users } from 'lucide-react';
import { usersApi } from '@/services';
import { useAuthStore } from '@/stores';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  AdminListShell,
  EmptyState,
  FilterPills,
  PortalDataTable,
  PortalPageHeader,
  RoleBadge,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { ACTIVE_STATUS_STYLES } from '@/constants/status';
import { formatDateTime } from '@/utils/format';
import type { User } from '@/types';

export function ManagerStaffView() {
  const { t, locale } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: usersResponse, isLoading } = useQuery({
    queryKey: ['manager-branch-staff', debouncedSearch, page, pageSize],
    queryFn: () =>
      usersApi.getAllPaged({
        role: 'STAFF',
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  const allStaffList = useMemo(() => usersResponse?.data ?? [], [usersResponse]);
  const staffList = useMemo(() => {
    if (statusFilter === 'ACTIVE') return allStaffList.filter((s) => s.isActive !== false);
    if (statusFilter === 'LOCKED') return allStaffList.filter((s) => s.isActive === false);
    return allStaffList;
  }, [allStaffList, statusFilter]);
  const activeCount = useMemo(
    () => allStaffList.filter((s) => s.isActive !== false).length,
    [allStaffList]
  );
  const lockedCount = useMemo(
    () => allStaffList.filter((s) => s.isActive === false).length,
    [allStaffList]
  );
  const meta = usersResponse?.meta ?? {
    total: 0,
    page,
    limit: pageSize,
    totalPages: 0,
    roleCounts: {},
  };

  const branchDisplayName = user?.branch
    ? getLocalizedBranchName(user.branch, locale)
    : locale === 'en'
    ? 'Assigned Branch'
    : 'Chi nhánh phụ trách';

  const columns: DataTableColumn<User>[] = useMemo(
    () => [
      {
        key: 'name',
        header: locale === 'en' ? 'Staff Member' : 'Nhân Viên',
        render: (row) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
              {(row.fullName || row.email || 'S').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[#231812] truncate">
                {row.fullName}
              </p>
              <RoleBadge role={row.role} compact hideIcon />
            </div>
          </div>
        ),
      },
      {
        key: 'contact',
        header: locale === 'en' ? 'Contact' : 'Liên Hệ',
        render: (row) => (
          <div className="space-y-0.5 text-xs text-stone-600">
            <p className="inline-flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-stone-400" />
              <span>{row.email}</span>
            </p>
            {row.phone && (
              <p className="flex items-center gap-1.5 font-mono text-[11px] text-stone-500">
                <Phone className="w-3 h-3 text-stone-400" />
                <span>{row.phone}</span>
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'branch',
        header: locale === 'en' ? 'Branch' : 'Chi Nhánh',
        render: (row) => (
          <span className="text-xs font-semibold text-stone-700">
            {row.branch
              ? getLocalizedBranchName(row.branch, locale)
              : branchDisplayName}
          </span>
        ),
      },
      {
        key: 'status',
        header: locale === 'en' ? 'Status' : 'Trạng Thái',
        className: 'whitespace-nowrap',
        render: (row) =>
          row.isActive !== false ? (
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${ACTIVE_STATUS_STYLES.ACTIVE}`}>
              {locale === 'en' ? 'Active' : 'Đang hoạt động'}
            </span>
          ) : (
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${ACTIVE_STATUS_STYLES.INACTIVE}`}>
              {locale === 'en' ? 'Locked' : 'Đã khóa'}
            </span>
          ),
      },
      {
        key: 'createdAt',
        header: locale === 'en' ? 'Joined' : 'Ngày Tạo',
        className: 'whitespace-nowrap text-xs font-mono text-stone-500',
        render: (row) => (row.createdAt ? formatDateTime(row.createdAt, locale) : '—'),
      },
    ],
    [locale, branchDisplayName]
  );

  return (
    <AdminListShell
      header={
        <PortalPageHeader
          compact
          badge={t.staffPortal.managerStaffBadge}
          badgeExtra={
            <div className="flex items-center gap-2 flex-wrap">
              <RoleBadge role="BRANCH_MANAGER" compact hideIcon />
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-semibold">
                {branchDisplayName}
              </span>
            </div>
          }
          title={t.staffPortal.managerStaffTitle}
          description={t.staffPortal.managerStaffDesc}
          icon={<Users className="w-5 h-5" />}
        />
      }
      toolbar={
        <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <FilterPills<'ALL' | 'ACTIVE' | 'LOCKED'>
            value={statusFilter}
            onChange={setStatusFilter}
            items={[
              {
                id: 'ALL',
                label: locale === 'en' ? 'All' : 'Tất cả',
                count: allStaffList.length,
              },
              {
                id: 'ACTIVE',
                label: locale === 'en' ? 'Active' : 'Đang hoạt động',
                count: activeCount,
              },
              {
                id: 'LOCKED',
                label: locale === 'en' ? 'Locked' : 'Đã khóa',
                count: lockedCount,
              },
            ]}
          />
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                locale === 'en'
                  ? 'Search staff by name, email, or phone...'
                  : 'Tìm nhân viên theo tên, email hoặc SĐT...'
              }
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-black/5 bg-[#F8F7F4] text-xs focus:outline-none focus:border-[#F37021] focus:bg-white"
            />
          </div>
        </div>
      }
    >
      <PortalDataTable
        fillHeight
        stickyHeader
        columns={columns}
        data={staffList}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        emptyState={
          <EmptyState
            icon={<Users className="w-8 h-8" />}
            title={
              locale === 'en'
                ? 'No staff assigned to this branch yet'
                : 'Chưa có nhân viên nào thuộc chi nhánh này'
            }
            description={
              locale === 'en'
                ? 'Administrators can create STAFF accounts and assign them to your branch.'
                : 'Quản trị viên có thể tạo tài khoản nhân viên (STAFF) và gán vào chi nhánh của bạn.'
            }
          />
        }
        footer={
          <TablePagination
            currentPage={meta.page || page}
            totalItems={meta.total}
            pageSize={meta.limit || pageSize}
            totalPagesOverride={meta.totalPages}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            itemLabel={locale === 'en' ? 'staff' : 'nhân viên'}
          />
        }
      />
    </AdminListShell>
  );
}

export default ManagerStaffView;
