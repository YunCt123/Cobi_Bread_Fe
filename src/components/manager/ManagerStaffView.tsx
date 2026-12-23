'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { managerStaffApi, type ResetManagerStaffPasswordResponse } from '@/services/managerStaffService';
import { useAuthStore } from '@/stores';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { getLocalizedBranchName, useTranslation } from '@/i18n';
import {
  ActionButtons,
  AdminListShell,
  EmptyState,
  FilterPills,
  IconActionButton,
  PortalAlertDialog,
  PortalDataTable,
  PortalDialog,
  PortalPageHeader,
  RoleBadge,
  StatusBadge,
  TablePagination,
  type DataTableColumn,
} from '@/components/common';
import { formatDateTime } from '@/utils/format';
import { getApiErrorMessage } from '@/utils/error';
import {
  validateCreateManagerStaff,
  validateUpdateManagerStaff,
  type ManagerStaffFormErrors,
} from '@/utils/managerStaffValidation';
import type { User } from '@/types';

type StaffStatusFilter = 'ALL' | 'ACTIVE' | 'LOCKED';

function getHttpStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

export function ManagerStaffView() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilter>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [createErrors, setCreateErrors] = useState<ManagerStaffFormErrors>({});
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Edit modal state
  const [editingStaff, setEditingStaff] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', phone: '' });
  const [editErrors, setEditErrors] = useState<ManagerStaffFormErrors>({});

  // Lock/Unlock confirm state
  const [togglingStaff, setTogglingStaff] = useState<User | null>(null);

  // Reset password confirm + one-time temporary password display state (memory only, never persisted)
  const [resettingStaff, setResettingStaff] = useState<User | null>(null);
  const [tempPasswordResult, setTempPasswordResult] = useState<{
    staffName: string;
    email: string;
    data: ResetManagerStaffPasswordResponse;
  } | null>(null);
  const [copiedTemp, setCopiedTemp] = useState(false);

  const isActiveParam =
    statusFilter === 'ACTIVE' ? true : statusFilter === 'LOCKED' ? false : undefined;

  const {
    data: staffResponse,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['manager-branch-staff', debouncedSearch, statusFilter, page, pageSize],
    queryFn: () =>
      managerStaffApi.list({
        search: debouncedSearch || undefined,
        isActive: isActiveParam,
        page,
        limit: pageSize,
      }),
    placeholderData: (prev) => prev,
  });

  const staffList = staffResponse?.data ?? [];
  const meta = staffResponse?.meta ?? {
    total: 0,
    page,
    limit: pageSize,
    totalPages: 0,
  };

  const invalidateStaff = () =>
    queryClient.invalidateQueries({ queryKey: ['manager-branch-staff'] });

  const createMutation = useMutation({
    mutationFn: managerStaffApi.create,
    onSuccess: () => {
      toast.success(
        locale === 'en'
          ? 'Staff account created successfully.'
          : 'Đã tạo tài khoản nhân viên thành công.'
      );
      setIsCreateOpen(false);
      setCreateForm({ fullName: '', email: '', phone: '', password: '' });
      setCreateErrors({});
      setShowCreatePassword(false);
      invalidateStaff();
    },
    onError: (err: unknown) => {
      const msg = getApiErrorMessage(
        err,
        locale === 'en'
          ? 'Unable to create staff account.'
          : 'Không thể tạo tài khoản nhân viên.'
      );
      if (getHttpStatus(err) === 409) {
        setCreateErrors((prev) => ({ ...prev, email: msg }));
      }
      toast.error(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, fullName, phone }: { id: string; fullName: string; phone: string }) =>
      managerStaffApi.update(id, { fullName, phone }),
    onSuccess: () => {
      toast.success(
        locale === 'en'
          ? 'Staff information updated.'
          : 'Đã cập nhật thông tin nhân viên.'
      );
      setEditingStaff(null);
      setEditErrors({});
      invalidateStaff();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Unable to update staff information.'
            : 'Không thể cập nhật thông tin nhân viên.'
        )
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      managerStaffApi.updateStatus(id, isActive),
    onSuccess: (updated) => {
      toast.success(
        updated.isActive !== false
          ? locale === 'en'
            ? `Unlocked account for ${updated.fullName}.`
            : `Đã mở khóa tài khoản ${updated.fullName}.`
          : locale === 'en'
          ? `Locked account for ${updated.fullName}.`
          : `Đã khóa tài khoản ${updated.fullName}.`
      );
      setTogglingStaff(null);
      invalidateStaff();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Unable to update account status.'
            : 'Không thể thay đổi trạng thái tài khoản.'
        )
      );
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (staff: User) =>
      managerStaffApi.resetPassword(staff.id).then((data) => ({ staff, data })),
    onSuccess: ({ staff, data }) => {
      setResettingStaff(null);
      setCopiedTemp(false);
      setTempPasswordResult({
        staffName: staff.fullName,
        email: staff.email,
        data,
      });
      toast.success(
        locale === 'en'
          ? 'Temporary password generated.'
          : 'Đã tạo mật khẩu tạm mới cho nhân viên.'
      );
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Unable to reset password.'
            : 'Không thể đặt lại mật khẩu.'
        )
      );
    },
  });

  const anyMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    statusMutation.isPending ||
    resetPasswordMutation.isPending;

  useTrackGlobalLoading(anyMutating);

  const openCreateModal = () => {
    setCreateForm({ fullName: '', email: '', phone: '', password: '' });
    setCreateErrors({});
    setShowCreatePassword(false);
    setIsCreateOpen(true);
  };

  const openEditModal = (row: User) => {
    setEditingStaff(row);
    setEditForm({
      fullName: row.fullName || '',
      phone: row.phone || '',
    });
    setEditErrors({});
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    const errors = validateCreateManagerStaff(createForm);
    setCreateErrors(errors);
    if (Object.keys(errors).length > 0) return;
    createMutation.mutate(createForm);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || updateMutation.isPending) return;
    const errors = validateUpdateManagerStaff(editForm);
    setEditErrors(errors);
    if (Object.keys(errors).length > 0) return;
    updateMutation.mutate({
      id: editingStaff.id,
      fullName: editForm.fullName,
      phone: editForm.phone,
    });
  };

  const handleCopyTempPassword = async () => {
    if (!tempPasswordResult) return;
    try {
      await navigator.clipboard.writeText(tempPasswordResult.data.temporaryPassword);
      setCopiedTemp(true);
      toast.success(
        locale === 'en' ? 'Temporary password copied.' : 'Đã sao chép mật khẩu tạm.'
      );
      window.setTimeout(() => setCopiedTemp(false), 2000);
    } catch {
      toast.error(
        locale === 'en'
          ? 'Could not copy automatically. Please copy manually.'
          : 'Không thể tự động sao chép, vui lòng bôi đen để chép.'
      );
    }
  };

  const closeTempPasswordModal = () => {
    setTempPasswordResult(null);
    setCopiedTemp(false);
  };

  const branchDisplayName = user?.branch
    ? getLocalizedBranchName(user.branch, locale)
    : locale === 'en'
    ? 'Assigned Branch'
    : 'Chi nhánh phụ trách';

  const columns: DataTableColumn<User>[] = useMemo(
    () => [
      {
        key: 'fullName',
        header: locale === 'en' ? 'Full Name' : 'Họ Tên',
        render: (row) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
              {(row.fullName || row.email || 'S').charAt(0).toUpperCase()}
            </div>
            <span className="text-xs sm:text-sm font-semibold text-[var(--foreground)] truncate">
              {row.fullName}
            </span>
          </div>
        ),
      },
      {
        key: 'email',
        header: 'Email',
        className: 'text-xs text-stone-700',
        render: (row) => <span className="break-all">{row.email}</span>,
      },
      {
        key: 'phone',
        header: locale === 'en' ? 'Phone' : 'Số Điện Thoại',
        className: 'whitespace-nowrap text-xs font-mono text-stone-600 tabular-nums',
        render: (row) => row.phone || '—',
      },
      {
        key: 'status',
        header: locale === 'en' ? 'Status' : 'Trạng Thái',
        className: 'whitespace-nowrap',
        render: (row) => (
          <StatusBadge
            variant="active"
            value={row.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
            label={
              row.isActive !== false
                ? locale === 'en'
                  ? 'Active'
                  : 'Đang hoạt động'
                : locale === 'en'
                ? 'Locked'
                : 'Đã khóa'
            }
          />
        ),
      },
      {
        key: 'createdAt',
        header: locale === 'en' ? 'Created At' : 'Ngày Tạo',
        className: 'whitespace-nowrap text-xs font-mono text-stone-600 tabular-nums',
        render: (row) => (row.createdAt ? formatDateTime(row.createdAt, locale) : '—'),
      },
      {
        key: 'actions',
        header: locale === 'en' ? 'Actions' : 'Thao Tác',
        stickyRight: true,
        headerClassName: 'text-right',
        className: 'text-right whitespace-nowrap',
        render: (row) => (
          <ActionButtons
            disabled={anyMutating}
            onEdit={() => openEditModal(row)}
            editLabel={locale === 'en' ? `Edit ${row.fullName}` : `Sửa ${row.fullName}`}
            onToggleStatus={() => setTogglingStaff(row)}
            isActive={row.isActive !== false}
            activeToggleLabel={
              locale === 'en'
                ? `Lock account ${row.fullName}`
                : `Khóa tài khoản ${row.fullName}`
            }
            inactiveToggleLabel={
              locale === 'en'
                ? `Unlock account ${row.fullName}`
                : `Mở khóa tài khoản ${row.fullName}`
            }
            extraActions={
              <IconActionButton
                icon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                label={
                  locale === 'en'
                    ? `Reset password for ${row.fullName}`
                    : `Đặt lại mật khẩu cho ${row.fullName}`
                }
                tone="primary"
                disabled={anyMutating}
                onClick={() => setResettingStaff(row)}
              />
            }
          />
        ),
      },
    ],
    [locale, anyMutating]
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
          description={`${t.staffPortal.managerStaffDesc} ${
            locale === 'en'
              ? 'Customer, B2B, and unassigned accounts are managed by Admin.'
              : 'Tài khoản Khách hàng, B2B và chưa gán chi nhánh do Admin quản lý.'
          }`}
          icon={<Users className="w-5 h-5" aria-hidden="true" />}
          actionLabel={locale === 'en' ? 'Create Staff' : 'Tạo nhân viên'}
          actionIcon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
          onAction={openCreateModal}
        />
      }
      toolbar={
        <div className="bg-white rounded-2xl border border-black/5 p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <FilterPills<StaffStatusFilter>
            ariaLabel={locale === 'en' ? 'Filter staff status' : 'Lọc trạng thái nhân viên'}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            items={[
              { id: 'ALL', label: locale === 'en' ? 'All' : 'Tất cả' },
              {
                id: 'ACTIVE',
                label: locale === 'en' ? 'Active' : 'Đang hoạt động',
              },
              { id: 'LOCKED', label: locale === 'en' ? 'Locked' : 'Đã khóa' },
            ]}
          />

          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              aria-label={
                locale === 'en'
                  ? 'Search staff by name, email, or phone'
                  : 'Tìm nhân viên theo họ tên, email hoặc số điện thoại'
              }
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                locale === 'en'
                  ? 'Search name, email, or phone…'
                  : 'Tìm họ tên, email hoặc SĐT…'
              }
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-black/5 bg-stone-50 text-xs focus:outline-none focus:bg-white focus:border-orange-500"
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
        errorState={
          isError ? (
            <EmptyState
              icon={<RefreshCw className="w-7 h-7 text-red-600" aria-hidden="true" />}
              title={
                locale === 'en'
                  ? 'Unable to load branch staff'
                  : 'Không thể tải danh sách nhân viên'
              }
              description={
                locale === 'en'
                  ? 'Please check your connection and try again.'
                  : 'Vui lòng kiểm tra kết nối máy chủ rồi bấm thử lại.'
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
          ) : undefined
        }
        emptyState={
          <EmptyState
            icon={<Users className="w-8 h-8" aria-hidden="true" />}
            title={
              locale === 'en'
                ? 'No staff accounts found'
                : 'Chưa có nhân viên nào phù hợp'
            }
            description={
              locale === 'en'
                ? 'Create a staff account for your branch to start handling POS and branch orders.'
                : 'Tạo tài khoản nhân viên mới để bắt đầu bán hàng tại quầy POS và xử lý đơn chi nhánh.'
            }
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-semibold text-white cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{locale === 'en' ? 'Create Staff' : 'Tạo nhân viên'}</span>
              </button>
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

      {/* Create Staff Dialog */}
      <PortalDialog
        open={isCreateOpen}
        onOpenChange={(next) => {
          if (!next && !createMutation.isPending) {
            setIsCreateOpen(false);
            setCreateErrors({});
          }
        }}
        title={locale === 'en' ? 'Create Branch Staff' : 'Tạo tài khoản nhân viên'}
        description={
          locale === 'en'
            ? `New accounts are automatically assigned role STAFF at ${branchDisplayName}.`
            : `Tài khoản tạo ra mặc định là Nhân viên (STAFF) thuộc chi nhánh của bạn (${branchDisplayName}).`
        }
        formId="manager-staff-create-form"
        submitLabel={locale === 'en' ? 'Create Staff' : 'Tạo nhân viên'}
        isPending={createMutation.isPending}
      >
        <form
          id="manager-staff-create-form"
          onSubmit={handleCreateSubmit}
          noValidate
          className="space-y-4 text-xs sm:text-sm"
        >
          <div>
            <label
              htmlFor="ms-create-name"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {locale === 'en' ? 'Full name *' : 'Họ và tên *'}
            </label>
            <input
              id="ms-create-name"
              type="text"
              autoComplete="name"
              value={createForm.fullName}
              onChange={(e) => {
                setCreateForm((p) => ({ ...p, fullName: e.target.value }));
                setCreateErrors((p) => ({ ...p, fullName: undefined }));
              }}
              placeholder={locale === 'en' ? 'e.g. Nguyen Minh Quan…' : 'VD: Nguyễn Minh Quân…'}
              className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] focus:outline-none focus:border-orange-500"
            />
            {createErrors.fullName && (
              <p className="mt-1 text-xs text-red-600">{createErrors.fullName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="ms-create-email"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Email *
            </label>
            <input
              id="ms-create-email"
              type="email"
              autoComplete="off"
              spellCheck={false}
              value={createForm.email}
              onChange={(e) => {
                setCreateForm((p) => ({ ...p, email: e.target.value }));
                setCreateErrors((p) => ({ ...p, email: undefined }));
              }}
              placeholder="staff.branch@cobibread.com"
              className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] focus:outline-none focus:border-orange-500"
            />
            {createErrors.email && (
              <p className="mt-1 text-xs text-red-600">{createErrors.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="ms-create-phone"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {locale === 'en' ? 'Phone (optional)' : 'Số điện thoại (tùy chọn)'}
            </label>
            <input
              id="ms-create-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={createForm.phone}
              onChange={(e) => {
                setCreateForm((p) => ({ ...p, phone: e.target.value }));
                setCreateErrors((p) => ({ ...p, phone: undefined }));
              }}
              placeholder="0901234567"
              className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] font-mono focus:outline-none focus:border-orange-500"
            />
            {createErrors.phone && (
              <p className="mt-1 text-xs text-red-600">{createErrors.phone}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="ms-create-password"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {locale === 'en' ? 'Initial password *' : 'Mật khẩu ban đầu *'}
            </label>
            <div className="relative">
              <input
                id="ms-create-password"
                type={showCreatePassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={createForm.password}
                onChange={(e) => {
                  setCreateForm((p) => ({ ...p, password: e.target.value }));
                  setCreateErrors((p) => ({ ...p, password: undefined }));
                }}
                placeholder={locale === 'en' ? 'Minimum 8 characters…' : 'Tối thiểu 8 ký tự…'}
                className="w-full h-10 pl-3 pr-10 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] focus:outline-none focus:border-orange-500"
              />
              <button
                type="button"
                aria-label={
                  showCreatePassword
                    ? locale === 'en'
                      ? 'Hide password'
                      : 'Ẩn mật khẩu'
                    : locale === 'en'
                    ? 'Show password'
                    : 'Hiện mật khẩu'
                }
                onClick={() => setShowCreatePassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-800 cursor-pointer"
              >
                {showCreatePassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {createErrors.password && (
              <p className="mt-1 text-xs text-red-600">{createErrors.password}</p>
            )}
          </div>

          <p className="rounded-xl bg-stone-50 border border-stone-200/80 px-3 py-2 text-[11px] text-stone-600 leading-relaxed">
            {locale === 'en'
              ? 'Role and branch are locked on the server. The created account is always a STAFF member of your assigned branch.'
              : 'Quyền hạn và chi nhánh được khóa cố định phía máy chủ. Tài khoản tạo ra luôn là Nhân viên thuộc chi nhánh của bạn.'}
          </p>
        </form>
      </PortalDialog>

      {/* Edit Staff Dialog */}
      <PortalDialog
        open={Boolean(editingStaff)}
        onOpenChange={(next) => {
          if (!next && !updateMutation.isPending) {
            setEditingStaff(null);
            setEditErrors({});
          }
        }}
        title={locale === 'en' ? 'Edit Staff Member' : 'Cập nhật nhân viên'}
        description={editingStaff?.email}
        formId="manager-staff-edit-form"
        submitLabel={locale === 'en' ? 'Save Changes' : 'Lưu thay đổi'}
        isPending={updateMutation.isPending}
      >
        <form
          id="manager-staff-edit-form"
          onSubmit={handleEditSubmit}
          noValidate
          className="space-y-4 text-xs sm:text-sm"
        >
          <div>
            <label
              htmlFor="ms-edit-email"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Email ({locale === 'en' ? 'read-only' : 'chỉ đọc'})
            </label>
            <input
              id="ms-edit-email"
              type="email"
              readOnly
              value={editingStaff?.email || ''}
              className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-stone-100 text-sm text-stone-600 cursor-not-allowed"
            />
          </div>

          <div>
            <label
              htmlFor="ms-edit-name"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {locale === 'en' ? 'Full name *' : 'Họ và tên *'}
            </label>
            <input
              id="ms-edit-name"
              type="text"
              value={editForm.fullName}
              onChange={(e) => {
                setEditForm((p) => ({ ...p, fullName: e.target.value }));
                setEditErrors((p) => ({ ...p, fullName: undefined }));
              }}
              className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] focus:outline-none focus:border-orange-500"
            />
            {editErrors.fullName && (
              <p className="mt-1 text-xs text-red-600">{editErrors.fullName}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="ms-edit-phone"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {locale === 'en' ? 'Phone (optional)' : 'Số điện thoại (tùy chọn)'}
            </label>
            <input
              id="ms-edit-phone"
              type="tel"
              inputMode="tel"
              value={editForm.phone}
              onChange={(e) => {
                setEditForm((p) => ({ ...p, phone: e.target.value }));
                setEditErrors((p) => ({ ...p, phone: undefined }));
              }}
              placeholder="0901234567"
              className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-white text-sm text-[var(--foreground)] font-mono focus:outline-none focus:border-orange-500"
            />
            {editErrors.phone && (
              <p className="mt-1 text-xs text-red-600">{editErrors.phone}</p>
            )}
          </div>
        </form>
      </PortalDialog>

      {/* Lock / Unlock Confirmation */}
      <PortalAlertDialog
        open={Boolean(togglingStaff)}
        title={
          togglingStaff?.isActive !== false
            ? locale === 'en'
              ? 'Lock Staff Account?'
              : 'Khóa tài khoản nhân viên?'
            : locale === 'en'
            ? 'Unlock Staff Account?'
            : 'Mở khóa tài khoản nhân viên?'
        }
        subtitle={togglingStaff ? `${togglingStaff.fullName} · ${togglingStaff.email}` : undefined}
        description={
          togglingStaff?.isActive !== false
            ? locale === 'en'
              ? `${togglingStaff?.fullName} will immediately lose access (including existing sessions) until unlocked.`
              : `Tài khoản ${togglingStaff?.fullName} sẽ bị ngắt quyền truy cập ngay lập tức (kể cả phiên JWT hiện tại) cho đến khi mở khóa lại.`
            : locale === 'en'
            ? `${togglingStaff?.fullName} will regain access to the branch staff portal.`
            : `Tài khoản ${togglingStaff?.fullName} sẽ có thể đăng nhập lại vào cổng nhân viên chi nhánh.`
        }
        confirmLabel={
          togglingStaff?.isActive !== false
            ? locale === 'en'
              ? 'Lock Account'
              : 'Khóa tài khoản'
            : locale === 'en'
            ? 'Unlock Account'
            : 'Mở khóa'
        }
        variant={togglingStaff?.isActive !== false ? 'danger' : 'primary'}
        isPending={statusMutation.isPending}
        onCancel={() => {
          if (!statusMutation.isPending) setTogglingStaff(null);
        }}
        onConfirm={() => {
          if (!togglingStaff || statusMutation.isPending) return;
          statusMutation.mutate({
            id: togglingStaff.id,
            isActive: togglingStaff.isActive === false,
          });
        }}
      />

      {/* Reset Password Confirmation */}
      <PortalAlertDialog
        open={Boolean(resettingStaff)}
        title={
          locale === 'en'
            ? 'Reset Staff Password?'
            : 'Đặt lại mật khẩu nhân viên?'
        }
        subtitle={
          resettingStaff ? `${resettingStaff.fullName} · ${resettingStaff.email}` : undefined
        }
        description={
          locale === 'en'
            ? `A new 14-character temporary password (valid 7 days) will replace ${resettingStaff?.fullName}'s current password and require changing on next login.`
            : `Hệ thống sẽ tạo mật khẩu tạm 14 ký tự (hiệu lực 7 ngày), thay thế mật khẩu hiện tại của ${resettingStaff?.fullName} và bắt buộc đổi mật khẩu ở lần đăng nhập tới.`
        }
        confirmLabel={locale === 'en' ? 'Reset Password' : 'Đặt lại mật khẩu'}
        variant="danger"
        isPending={resetPasswordMutation.isPending}
        onCancel={() => {
          if (!resetPasswordMutation.isPending) setResettingStaff(null);
        }}
        onConfirm={() => {
          if (!resettingStaff || resetPasswordMutation.isPending) return;
          resetPasswordMutation.mutate(resettingStaff);
        }}
      />

      {/* One-Time Temporary Password Display Modal (never stored persistently) */}
      <PortalDialog
        open={Boolean(tempPasswordResult)}
        onOpenChange={(next) => {
          if (!next) closeTempPasswordModal();
        }}
        title={
          locale === 'en'
            ? 'Temporary Password Issued'
            : 'Mật khẩu tạm đã được tạo'
        }
        description={
          tempPasswordResult
            ? `${tempPasswordResult.staffName} · ${tempPasswordResult.email}`
            : undefined
        }
        maxWidth="md"
        footer={
          <button
            type="button"
            onClick={closeTempPasswordModal}
            className="inline-flex h-9 items-center justify-center rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 text-xs font-semibold text-white cursor-pointer"
          >
            {locale === 'en' ? 'I have copied it, close' : 'Tôi đã lưu, đóng'}
          </button>
        }
      >
        {tempPasswordResult && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
              {locale === 'en'
                ? 'This password is shown ONCE only. Closing this dialog clears it permanently. The staff member must change it on first login.'
                : 'Mật khẩu tạm này chỉ hiển thị MỘT LẦN duy nhất. Khi đóng hộp thoại sẽ không thể xem lại. Nhân viên bắt buộc đổi mật khẩu ở lần đăng nhập tiếp theo.'}
            </div>

            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 font-mono text-sm font-semibold text-[var(--foreground)] select-all break-all">
                {tempPasswordResult.data.temporaryPassword}
              </code>
              <button
                type="button"
                onClick={handleCopyTempPassword}
                aria-label={locale === 'en' ? 'Copy temporary password' : 'Sao chép mật khẩu tạm'}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 hover:border-orange-500 hover:text-orange-700 cursor-pointer"
              >
                {copiedTemp ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>{locale === 'en' ? 'Copied' : 'Đã sao chép'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{locale === 'en' ? 'Copy' : 'Sao chép'}</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-stone-600 tabular-nums">
              {locale === 'en' ? 'Expires at: ' : 'Hết hạn lúc: '}
              {formatDateTime(tempPasswordResult.data.tempPasswordExpiresAt, locale)}
            </p>
          </div>
        )}
      </PortalDialog>
    </AdminListShell>
  );
}

export default ManagerStaffView;
