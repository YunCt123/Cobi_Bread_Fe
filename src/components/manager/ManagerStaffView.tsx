'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Mail, Phone, Search, Users } from 'lucide-react';
import { usersApi } from '@/services';
import { useAuthStore } from '@/stores';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  AdminListShell,
  EmptyState,
  PortalDataTable,
  PortalPageHeader,
  RoleBadge,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { formatDateTime } from '@/utils/format';
import type { User } from '@/types';

export function ManagerStaffView() {
  const { t, locale } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: usersResponse, isLoading } = useQuery({
    queryKey: ['manager-branch-staff', search, page, pageSize],
    queryFn: () =>
      usersApi.getAllPaged({
        role: 'STAFF',
        search: search.trim() || undefined,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  const staffList = usersResponse?.data ?? [];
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
            <div className="w-8 h-8 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-extrabold text-xs flex items-center justify-center shrink-0">
              {(row.fullName || row.email || 'S').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-[#231812] truncate">
                {row.fullName}
              </p>
              <RoleBadge role={row.role} compact />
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
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
              {locale === 'en' ? 'Active' : 'Đang hoạt động'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-500 text-[11px] font-bold">
              {locale === 'en' ? 'Inactive' : 'Đã khóa'}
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
              <RoleBadge role="BRANCH_MANAGER" compact />
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
                <Building2 className="w-3 h-3 text-[#F37021]" />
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
        <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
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
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-stone-200 bg-[#FAF7F2]/60 text-xs sm:text-sm focus:outline-none focus:border-[#F37021] focus:bg-white"
            />
          </div>
          <span className="text-xs font-bold text-stone-500 tabular-nums shrink-0">
            {meta.total} {locale === 'en' ? 'staff' : 'nhân viên'}
          </span>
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
