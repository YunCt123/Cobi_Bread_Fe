'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SEARCH_DEBOUNCE_MS, useDebounce } from '@/hooks/useDebounce';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';
import { toast } from 'sonner';
import {
  Users,
  UserPlus,
  Search,
  ShieldCheck,
  Store,
  Mail,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AdminListShell,
  PortalPageHeader,
  PortalDialog,
  PortalDataTable,
  RoleBadge,
  TablePagination,
  EmptyState,
  FilterPills,
  PortalAlertDialog,
  ActionButtons,
  type DataTableColumn,
} from '@/components/common';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { useAuthStore } from '@/stores/auth.store';
import { usersApi, branchesApi } from '@/services';
import { Branch, CreateUserInput, Role, User } from '@/types';
import { useTranslation, getLocalizedBranchName } from '@/i18n';
import { ACTIVE_STATUS_STYLES } from '@/constants/status';
import { getApiErrorMessage } from '@/utils/error';
import { formatNumber } from '@/utils/format';
import {
  getDefaultHomeRouteForRole,
  requiresBranchAssignment,
} from '@/utils/roleRouting';

export function AdminUsersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightParam = searchParams.get('highlight')?.trim() || '';
  const queryClient = useQueryClient();
  const { user: currentUser, isHydrated } = useAuthStore();
  const { t, locale } = useTranslation();

  const [roleTab, setRoleTab] = useState<'ALL' | Role>('ALL');
  // Decoupled from Admin sidebar branch scope: Admin defaults to viewing ALL accounts system-wide.
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'LOCKED'>('ALL');
  const [searchDraft, setSearchDraft] = useState({
    base: highlightParam,
    value: highlightParam,
  });
  const searchInput =
    searchDraft.base === highlightParam ? searchDraft.value : highlightParam;
  const setSearchInput = (val: string) =>
    setSearchDraft({ base: highlightParam, value: val });
  const debouncedSearch = useDebounce(searchInput.trim().toLowerCase(), SEARCH_DEBOUNCE_MS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [togglingUser, setTogglingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  const [formData, setFormData] = useState<CreateUserInput>({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    role: 'BRANCH_MANAGER',
    branchId: '',
  });

  useEffect(() => {
    if (!isHydrated) return;
    if (!currentUser) {
      router.push('/login?redirect=/admin/users');
      return;
    }
    if (currentUser.role !== 'ADMIN') {
      router.push(
        getDefaultHomeRouteForRole(
          currentUser.role,
          Boolean(currentUser.mustChangePassword)
        )
      );
    }
  }, [isHydrated, currentUser, router]);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches', locale],
    queryFn: () => branchesApi.getBranches(locale),
    enabled: Boolean(isHydrated && currentUser?.role === 'ADMIN'),
  });

  const {
    data: usersRes,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['admin-users', roleTab, branchFilter, debouncedSearch, page, pageSize],
    queryFn: () =>
      usersApi.getAllPaged({
        role: roleTab === 'ALL' ? undefined : roleTab,
        branchId: branchFilter === 'ALL' ? undefined : branchFilter,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    enabled: Boolean(isHydrated && currentUser?.role === 'ADMIN'),
    placeholderData: (prev) => prev,
  });
  const allUsers = usersRes?.data ?? [];
  const usersMeta = usersRes?.meta;

  // BE GET /users does not yet accept an `isActive` query parameter (whitelist strips it),
  // so status filtering applies to the currently loaded server page and is labeled in the UI.
  const filteredUsers = useMemo(() => {
    if (statusFilter === 'ALL') return allUsers;
    return allUsers.filter((u) =>
      statusFilter === 'ACTIVE' ? u.isActive !== false : u.isActive === false
    );
  }, [allUsers, statusFilter]);
  const paginatedUsers = filteredUsers;
  const safePage = usersMeta?.page ?? page;

  const counts = {
    ALL: usersMeta?.roleCounts?.ALL ?? allUsers.length,
    CUSTOMER: usersMeta?.roleCounts?.CUSTOMER ?? 0,
    B2B: usersMeta?.roleCounts?.B2B ?? 0,
    STAFF: usersMeta?.roleCounts?.STAFF ?? 0,
    BRANCH_MANAGER: usersMeta?.roleCounts?.BRANCH_MANAGER ?? 0,
    ADMIN: usersMeta?.roleCounts?.ADMIN ?? 0,
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserInput) => usersApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(
        locale === 'en'
          ? `Account created for ${created.email}`
          : `Đã tạo tài khoản ${created.email} thành công!`
      );
      setIsCreateModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to create user account' : 'Không thể tạo tài khoản người dùng'
        )
      );
    },
  });

  const assignBranchMutation = useMutation({
    mutationFn: async ({
      id,
      fullName,
      role,
      branchId,
    }: {
      id: string;
      fullName: string;
      role: Role;
      branchId: string | null;
    }) => {
      try {
        return await usersApi.assignBranch(id, { branchId, role, fullName });
      } catch {
        return await usersApi.update(id, { fullName, role, branchId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(
        locale === 'en'
          ? 'Updated role & branch assignment!'
          : 'Đã cập nhật phân quyền & gán chi nhánh thành công!'
      );
      setEditingUser(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Failed to update branch assignment'
            : 'Không thể cập nhật phân quyền & chi nhánh'
        )
      );
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      usersApi.updateStatus(id, isActive),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(
        vars.isActive
          ? locale === 'en'
            ? 'Account unlocked successfully!'
            : 'Đã mở khóa tài khoản thành công!'
          : locale === 'en'
          ? 'Account locked!'
          : 'Đã khóa tài khoản người dùng!'
      );
      setTogglingUser(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Could not update account status' : 'Không thể đổi trạng thái tài khoản'
        )
      );
      setTogglingUser(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => usersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success(
        locale === 'en' ? 'User account deleted!' : 'Đã xóa tài khoản người dùng thành công!'
      );
      setDeletingUser(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Cannot delete user account' : 'Không thể xóa tài khoản người dùng này'
        )
      );
      setDeletingUser(null);
    },
  });

  useTrackGlobalLoading(
    createMutation.isPending ||
      assignBranchMutation.isPending ||
      toggleStatusMutation.isPending ||
      deleteMutation.isPending
  );

  const openCreateManagerModal = () => {
    setFormData({
      fullName: '',
      email: '',
      password: '',
      phone: '',
      role: 'BRANCH_MANAGER',
      branchId: branches[0]?.id || '',
    });
    setIsCreateModalOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const role = (formData.role || 'STAFF') as Role;
    const needsBranch = requiresBranchAssignment(role);
    const resolvedBranchId = needsBranch
      ? formData.branchId || branches[0]?.id || ''
      : null;

    if (needsBranch && !resolvedBranchId) {
      toast.error(
        locale === 'en'
          ? 'Please select an assigned branch for this role.'
          : 'Vui lòng chọn chi nhánh gán cho vai trò này.'
      );
      return;
    }

    createMutation.mutate({
      fullName: formData.fullName.trim(),
      email: formData.email.trim(),
      password: formData.password,
      phone: formData.phone?.trim() || undefined,
      role,
      branchId: resolvedBranchId,
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const needsBranch = requiresBranchAssignment(editingUser.role);
    const resolvedBranchId = needsBranch
      ? editingUser.branchId || branches[0]?.id || ''
      : null;

    if (needsBranch && !resolvedBranchId) {
      toast.error(
        locale === 'en'
          ? 'Please select an assigned branch for this role.'
          : 'Vui lòng chọn chi nhánh gán cho vai trò này.'
      );
      return;
    }

    assignBranchMutation.mutate({
      id: editingUser.id,
      fullName: editingUser.fullName.trim(),
      role: editingUser.role,
      branchId: resolvedBranchId,
    });
  };

  const handleRefresh = async () => {
    const res = await refetch();
    if (res.isError) {
      toast.error(
        locale === 'en' ? 'Failed to reload user accounts' : 'Không thể tải lại danh sách tài khoản'
      );
    } else {
      toast.success(
        locale === 'en' ? 'Refreshed user list from server' : 'Đã làm mới danh sách tài khoản'
      );
    }
  };

  const columns: DataTableColumn<User>[] = [
    {
      key: 'user',
      header: locale === 'en' ? 'User / Email' : 'Người Dùng & Email',
      className: 'px-5 py-4',
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#231812] text-white font-bold text-xs flex items-center justify-center shrink-0">
            {u.fullName ? u.fullName.charAt(0).toUpperCase() : 'U'}
          </div>
          <div className="min-w-0">
            <p className="font-bold text-[#231812] truncate">{u.fullName}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-500 font-mono">
              <span className="inline-flex items-center gap-1 truncate">
                <Mail className="w-3 h-3 text-stone-400" />
                {u.email}
              </span>
              {u.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-stone-400" />
                  {u.phone}
                </span>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: locale === 'en' ? 'Role' : 'Vai Trò',
      className: 'px-5 py-4 whitespace-nowrap',
      render: (u) => <RoleBadge role={u.role} hideIcon />,
    },
    {
      key: 'branch',
      header: locale === 'en' ? 'Assigned Branch' : 'Chi Nhánh Phụ Trách',
      className: 'px-5 py-4 whitespace-nowrap text-xs',
      render: (u) => {
        const assignedBranch =
          u.branch || branches.find((b) => b.id === u.branchId) || null;
        if (u.role === 'ADMIN') {
          return (
            <span className="font-semibold text-purple-700">
              {locale === 'en' ? 'All Branches (HQ)' : 'Toàn hệ thống'}
            </span>
          );
        }
        if (assignedBranch) {
          return (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#231812]">
              <Store className="w-3.5 h-3.5 text-[#F37021]" />
              {getLocalizedBranchName(assignedBranch, locale)}
            </span>
          );
        }
        return (
          <span className="text-stone-500">
            {locale === 'en' ? 'Unassigned' : 'Chưa gán chi nhánh'}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: locale === 'en' ? 'Status' : 'Trạng Thái',
      className: 'px-5 py-4 whitespace-nowrap',
      render: (u) => {
        const isActive = u.isActive !== false;
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
              isActive ? ACTIVE_STATUS_STYLES.ACTIVE : ACTIVE_STATUS_STYLES.INACTIVE
            }`}
          >
            {isActive
              ? locale === 'en'
                ? 'Active'
                : 'Hoạt động'
              : locale === 'en'
              ? 'Locked'
              : 'Đã khóa'}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: locale === 'en' ? 'Actions' : 'Thao Tác',
      stickyRight: true,
      headerClassName: 'text-right px-5 py-3.5',
      className: 'px-5 py-4 text-right whitespace-nowrap',
      render: (u) => {
        const isActive = u.isActive !== false;
        const isSelf = u.id === currentUser?.id || u.email === currentUser?.email;
        return (
          <ActionButtons
            onEdit={() =>
              setEditingUser({
                ...u,
                branchId:
                  u.branchId ||
                  u.branch?.id ||
                  (requiresBranchAssignment(u.role) ? branches[0]?.id || '' : null),
              })
            }
            editTitle={locale === 'en' ? 'Assign role & branch' : 'Phân quyền & gán chi nhánh'}
            onToggleStatus={!isSelf ? () => setTogglingUser(u) : undefined}
            isActive={isActive}
            toggleMode="lock"
            onDelete={!isSelf ? () => setDeletingUser(u) : undefined}
            deleteTitle={locale === 'en' ? 'Delete user' : 'Xóa tài khoản'}
          />
        );
      },
    },
  ];

  return (
    <PortalShell roleMode="ADMIN">
      <AdminListShell
        header={
          <PortalPageHeader
            compact
            badge={
              locale === 'en' ? 'Identity & Access Management' : 'Quản Trị Người Dùng & Phân Quyền'
            }
            title={
              locale === 'en'
                ? 'Users, Staff, B2B & Branch Managers'
                : 'Quản Lý Tài Khoản, Nhân Viên & Đối Tác B2B'
            }
            description={
              locale === 'en'
                ? 'Manage all system accounts (Admin, Manager, Staff, B2B, Customer, and unassigned accounts).'
                : 'Quản lý toàn bộ tài khoản toàn hệ thống (Admin, Quản lý, Nhân viên, B2B, Khách hàng và chưa gán chi nhánh).'
            }
            icon={<Users className="w-6 h-6" />}
            actionLabel={locale === 'en' ? 'Create Account' : 'Tạo tài khoản mới'}
            actionIcon={<UserPlus className="w-4 h-4" />}
            onAction={openCreateManagerModal}
            rightSlot={
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isFetching}
                className="h-10 px-3.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-[#231812] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`}
                />
                <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
              </button>
            }
          />
        }
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs space-y-2.5">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-3">
              <FilterPills<'ALL' | Role>
                value={roleTab}
                onChange={(next) => {
                  setRoleTab(next);
                  setPage(1);
                }}
                items={[
                  {
                    id: 'ALL',
                    label: locale === 'en' ? 'All Users' : 'Tất cả',
                    count: counts.ALL,
                  },
                  {
                    id: 'ADMIN',
                    label: t.roles.ADMIN,
                    count: counts.ADMIN,
                  },
                  {
                    id: 'BRANCH_MANAGER',
                    label: t.roles.BRANCH_MANAGER,
                    count: counts.BRANCH_MANAGER,
                  },
                  {
                    id: 'STAFF',
                    label: t.roles.STAFF,
                    count: counts.STAFF,
                  },
                  {
                    id: 'B2B',
                    label: t.roles.B2B,
                    count: counts.B2B,
                  },
                  {
                    id: 'CUSTOMER',
                    label: t.roles.CUSTOMER,
                    count: counts.CUSTOMER,
                  },
                ]}
              />

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <div className="w-full sm:w-48">
                  <Select
                    value={branchFilter}
                    onValueChange={(val) => {
                      setBranchFilter(val);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger
                      aria-label={locale === 'en' ? 'Filter by branch' : 'Lọc theo chi nhánh'}
                      className="h-9 sm:h-10 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">
                        {locale === 'en' ? 'All branches' : 'Tất cả chi nhánh'}
                      </SelectItem>
                      <SelectItem value="UNASSIGNED">
                        {locale === 'en' ? 'Unassigned' : 'Chưa gán chi nhánh'}
                      </SelectItem>
                      {branches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {getLocalizedBranchName(b, locale)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="w-full sm:w-40">
                  <Select
                    value={statusFilter}
                    onValueChange={(val) =>
                      setStatusFilter(val as 'ALL' | 'ACTIVE' | 'LOCKED')
                    }
                  >
                    <SelectTrigger
                      aria-label={locale === 'en' ? 'Filter by status' : 'Lọc theo trạng thái'}
                      className="h-9 sm:h-10 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">
                        {locale === 'en' ? 'All statuses' : 'Mọi trạng thái'}
                      </SelectItem>
                      <SelectItem value="ACTIVE">
                        {locale === 'en' ? 'Active' : 'Đang hoạt động'}
                      </SelectItem>
                      <SelectItem value="LOCKED">
                        {locale === 'en' ? 'Locked' : 'Đã khóa'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="relative w-full sm:w-64 shrink-0">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setPage(1);
                    }}
                    placeholder={
                      locale === 'en' ? 'Search name, email, phone...' : 'Tìm theo họ tên, email, SĐT...'
                    }
                    className="h-9 sm:h-10 w-full pl-9 pr-4 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
                  />
                </div>
              </div>
            </div>

            {statusFilter !== 'ALL' && (
              <p className="text-[11px] text-amber-700">
                {locale === 'en'
                  ? 'Filtering active/locked status within the current page (BE GET /users does not yet support server-side isActive filter).'
                  : 'Đang lọc trạng thái trên trang hiện tại (BE GET /users chưa hỗ trợ lọc isActive phía máy chủ).'}
              </p>
            )}
          </div>
        }
      >
        <PortalDataTable
          fillHeight
          stickyHeader
          columns={columns}
          data={paginatedUsers}
          keyExtractor={(u) => u.id}
          isLoading={isLoading}
          loadingRows={5}
          emptyState={
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title={
                locale === 'en' ? 'No matching users found' : 'Không tìm thấy tài khoản nào khớp'
              }
              description={
                locale === 'en'
                  ? 'Try switching the role tab, clearing the branch filter, or creating a new user account.'
                  : 'Hãy thử đổi tab vai trò, bỏ lọc chi nhánh hoặc bấm Tạo tài khoản mới.'
              }
            />
          }
          footer={
            <TablePagination
              currentPage={safePage}
              totalItems={usersMeta?.total ?? filteredUsers.length}
              pageSize={pageSize}
              totalPagesOverride={usersMeta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'users' : 'tài khoản'}
            />
          }
        />
      </AdminListShell>

      {/* Create User Account Modal */}
      <PortalDialog
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
        title={
          locale === 'en' ? 'Create New User Account' : 'Tạo Tài Khoản Người Dùng / Manager'
        }
        maxWidth="md"
        formId="create-user-form"
        isPending={createMutation.isPending}
        submitLabel={locale === 'en' ? 'Create Account' : 'Tạo tài khoản'}
      >
        <form
          id="create-user-form"
          onSubmit={handleCreateSubmit}
          className="space-y-4 text-xs sm:text-sm"
        >
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Full Name *' : 'Họ và tên *'}
            </label>
            <input
              type="text"
              required
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              placeholder="Nguyễn Văn Quản Lý"
              className="h-10 w-full px-3.5 rounded-xl border border-stone-300 focus:outline-none focus:border-[#F37021]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                Email *
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="manager.aeon@cobibread.com"
                className="h-10 w-full px-3.5 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Phone' : 'Số điện thoại'}
              </label>
              <input
                type="tel"
                value={formData.phone || ''}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="0909 123 456"
                className="h-10 w-full px-3.5 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Initial Password *' : 'Mật khẩu khởi tạo *'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              placeholder={locale === 'en' ? 'Minimum 6 characters' : 'Tối thiểu 6 ký tự'}
              className="h-10 w-full px-3.5 rounded-xl border border-stone-300 focus:outline-none focus:border-[#F37021]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Role *' : 'Vai trò *'}
              </label>
              <Select
                value={formData.role || 'BRANCH_MANAGER'}
                onValueChange={(val) => {
                  const nextRole = val as Role;
                  setFormData({
                    ...formData,
                    role: nextRole,
                    branchId: requiresBranchAssignment(nextRole)
                      ? formData.branchId || branches[0]?.id || ''
                      : '',
                  });
                }}
              >
                <SelectTrigger aria-label="Select user role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="STAFF">{t.roles.STAFF}</SelectItem>
                  <SelectItem value="BRANCH_MANAGER">{t.roles.BRANCH_MANAGER}</SelectItem>
                  <SelectItem value="B2B">{t.roles.B2B}</SelectItem>
                  <SelectItem value="CUSTOMER">{t.roles.CUSTOMER}</SelectItem>
                  <SelectItem value="ADMIN">{t.roles.ADMIN}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {requiresBranchAssignment((formData.role || 'CUSTOMER') as Role) && (
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                  {locale === 'en' ? 'Assigned Branch *' : 'Chi nhánh gán *'}
                </label>
                <Select
                  value={formData.branchId || branches[0]?.id || ''}
                  onValueChange={(val) => setFormData({ ...formData, branchId: val })}
                >
                  <SelectTrigger aria-label="Select assigned branch">
                    <SelectValue
                      placeholder={
                        locale === 'en' ? '-- Select branch --' : '-- Chọn chi nhánh --'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {getLocalizedBranchName(b, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </form>
      </PortalDialog>

      {/* Edit User Role & Assigned Branch Modal */}
      <PortalDialog
        open={Boolean(editingUser)}
        onOpenChange={(next) => !next && setEditingUser(null)}
        title={
          locale === 'en'
            ? 'Update Role & Branch Assignment'
            : 'Phân Quyền & Gán Chi Nhánh Phụ Trách'
        }
        description={editingUser?.email}
        maxWidth="md"
        formId="edit-user-form"
        isPending={assignBranchMutation.isPending}
        submitLabel={locale === 'en' ? 'Save Assignment' : 'Lưu phân quyền'}
      >
        {editingUser && (
          <form
            id="edit-user-form"
            onSubmit={handleEditSubmit}
            className="space-y-4 text-xs sm:text-sm"
          >
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en' ? 'Full Name *' : 'Họ và tên *'}
              </label>
              <input
                type="text"
                required
                value={editingUser.fullName}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, fullName: e.target.value })
                }
                className="h-10 w-full px-3.5 rounded-xl border border-stone-300 focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en' ? 'System Role *' : 'Vai trò hệ thống *'}
              </label>
              <Select
                value={editingUser.role}
                onValueChange={(val) => {
                  const nextRole = val as Role;
                  setEditingUser({
                    ...editingUser,
                    role: nextRole,
                    branchId: requiresBranchAssignment(nextRole)
                      ? editingUser.branchId || branches[0]?.id || ''
                      : null,
                  });
                }}
              >
                <SelectTrigger aria-label="Edit user system role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER">{t.roles.CUSTOMER}</SelectItem>
                  <SelectItem value="B2B">{t.roles.B2B}</SelectItem>
                  <SelectItem value="STAFF">{t.roles.STAFF}</SelectItem>
                  <SelectItem value="BRANCH_MANAGER">{t.roles.BRANCH_MANAGER}</SelectItem>
                  <SelectItem value="ADMIN">{t.roles.ADMIN}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {requiresBranchAssignment(editingUser.role) && (
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                  {locale === 'en' ? 'Assigned Branch *' : 'Chi nhánh phụ trách *'}
                </label>
                <Select
                  value={editingUser.branchId || branches[0]?.id || ''}
                  onValueChange={(val) =>
                    setEditingUser({ ...editingUser, branchId: val })
                  }
                >
                  <SelectTrigger aria-label="Edit assigned branch">
                    <SelectValue
                      placeholder={
                        locale === 'en' ? '-- Select branch --' : '-- Chọn chi nhánh --'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {getLocalizedBranchName(b, locale)} ({b.city})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </form>
        )}
      </PortalDialog>

      {/* Lock / Unlock Account AlertDialog */}
      <PortalAlertDialog
        open={Boolean(togglingUser)}
        title={
          togglingUser?.isActive !== false
            ? locale === 'en'
              ? 'Lock User Account?'
              : 'Xác nhận khóa tài khoản?'
            : locale === 'en'
            ? 'Unlock User Account?'
            : 'Mở khóa tài khoản?'
        }
        subtitle={togglingUser?.email}
        description={
          togglingUser?.isActive !== false
            ? locale === 'en'
              ? 'This user will not be able to sign in or perform operations while locked.'
              : 'Khi bị khóa, tài khoản này sẽ tạm thời không thể đăng nhập hoặc thao tác trên hệ thống.'
            : locale === 'en'
            ? 'Restore full login and role access for this user account.'
            : 'Khôi phục quyền đăng nhập và thao tác bình thường cho tài khoản này.'
        }
        variant={togglingUser?.isActive !== false ? 'warning' : 'primary'}
        isPending={toggleStatusMutation.isPending}
        onCancel={() => setTogglingUser(null)}
        onConfirm={() =>
          togglingUser &&
          toggleStatusMutation.mutate({
            id: togglingUser.id,
            isActive: togglingUser.isActive === false,
          })
        }
      />

      {/* Delete User AlertDialog */}
      <PortalAlertDialog
        open={Boolean(deletingUser)}
        title={locale === 'en' ? 'Delete User Account?' : 'Xác nhận xóa tài khoản?'}
        subtitle={deletingUser?.email}
        description={
          locale === 'en'
            ? 'Are you sure you want to permanently remove this user account? Accounts with historical orders may be protected by the server.'
            : 'Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản này? Nếu tài khoản đã có lịch sử đơn hàng, hệ thống có thể từ chối xóa để bảo toàn dữ liệu.'
        }
        confirmLabel={locale === 'en' ? 'Confirm Delete' : 'Xác nhận xóa'}
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => setDeletingUser(null)}
        onConfirm={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
      />
    </PortalShell>
  );
}

export default AdminUsersView;
