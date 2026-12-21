'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Layers, Plus, RefreshCw, Search } from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AdminListShell,
  PortalPageHeader,
  PortalDialog,
  PortalDataTable,
  TablePagination,
  EmptyState,
  PortalAlertDialog,
  ActionButtons,
  type DataTableColumn,
} from '@/components/common';
import { useAuthStore } from '@/stores/auth.store';
import { categoriesApi } from '@/services';
import { Category, CreateCategoryInput, UpdateCategoryInput } from '@/types';
import { useTranslation, getLocalizedCategoryName } from '@/i18n';
import { getApiErrorMessage } from '@/utils/error';
import { formatNumber } from '@/utils/format';
import { REALTIME_EVENTS } from '@/lib/realtimeHelpers';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import { useTrackGlobalLoading } from '@/hooks/useGlobalLoading';

export function AdminCategoriesView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isHydrated } = useAuthStore();
  const { locale } = useTranslation();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    nameEn: '',
    slug: '',
    displayOrder: 1,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.push('/login?redirect=/admin/categories');
      return;
    }
    if (user.role !== 'ADMIN') {
      router.push(user.role === 'BRANCH_MANAGER' ? '/manager' : '/');
    }
  }, [isHydrated, user, router]);

  const { data: categoriesRes, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['categories', locale, debouncedSearch, page, pageSize],
    queryFn: () =>
      categoriesApi.getAllPaged({
        lang: locale,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
      }),
    enabled: Boolean(isHydrated && user?.role === 'ADMIN'),
    placeholderData: (prev) => prev,
  });
  const categories = categoriesRes?.data ?? [];
  const categoriesMeta = categoriesRes?.meta;

  useRealtimeEvent(
    REALTIME_EVENTS.CATEGORY_UPDATED,
    () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    { enabled: Boolean(isHydrated && user?.role === 'ADMIN') }
  );

  const filteredCategories = categories;
  const paginatedCategories = categories;
  const safePage = categoriesMeta?.page ?? page;

  const createMutation = useMutation({
    mutationFn: (payload: CreateCategoryInput) => categoriesApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success(
        locale === 'en'
          ? `Added category "${created.name}"!`
          : `Đã thêm danh mục "${created.name}" thành công!`
      );
      closeModal();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to create category' : 'Không thể tạo danh mục mới'
        )
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCategoryInput }) =>
      categoriesApi.update(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success(
        locale === 'en'
          ? `Updated category "${updated.name}"!`
          : `Cập nhật danh mục "${updated.name}" thành công!`
      );
      closeModal();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Failed to update category' : 'Không thể cập nhật danh mục'
        )
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoriesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success(
        locale === 'en' ? 'Category deleted successfully!' : 'Đã xóa danh mục thành công!'
      );
      setDeletingCategory(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en'
            ? 'Cannot delete category containing products'
            : 'Không thể xóa danh mục đang chứa sản phẩm'
        )
      );
      setDeletingCategory(null);
    },
  });

  useTrackGlobalLoading(
    createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending
  );

  const openAddModal = () => {
    setEditingCategory(null);
    setFormData({
      name: '',
      nameEn: '',
      slug: '',
      displayOrder: (categories.length || 0) + 1,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    setFormData({
      name: cat.name,
      nameEn: cat.nameEn || getLocalizedCategoryName(cat, 'en'),
      slug: cat.slug,
      displayOrder: cat.displayOrder,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: CreateCategoryInput = {
      name: formData.name.trim(),
      nameEn: formData.nameEn.trim() || undefined,
      slug: formData.slug.trim() || undefined,
      displayOrder: Number(formData.displayOrder),
    };

    if (editingCategory) {
      updateMutation.mutate({ id: editingCategory.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const columns: DataTableColumn<Category>[] = [
    {
      key: 'displayOrder',
      header: locale === 'en' ? 'Order (#)' : 'Thứ Tự (#)',
      className: 'px-5 py-4 font-mono font-bold text-[#F37021] w-28',
      render: (cat) => `#${formatNumber(cat.displayOrder)}`,
    },
    {
      key: 'name',
      header: locale === 'en' ? 'Category Name (VI / EN)' : 'Tên Danh Mục (VI / EN)',
      className: 'px-5 py-4 font-bold text-[#231812]',
      render: (cat) => (
        <div>
          <span className="block">{cat.name}</span>
          <span className="block text-[11px] font-medium text-stone-400 mt-0.5">
            EN: {cat.nameEn || getLocalizedCategoryName(cat, 'en')}
          </span>
        </div>
      ),
    },
    {
      key: 'slug',
      header: 'Slug',
      className: 'px-5 py-4 font-mono text-xs text-stone-500',
      render: (cat) => cat.slug,
    },
    {
      key: 'productsCount',
      header: locale === 'en' ? 'Products Count' : 'Số Sản Phẩm',
      className: 'px-5 py-4 text-xs font-semibold text-[#231812] tabular-nums',
      render: (cat) =>
        cat._count?.products !== undefined ? (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-orange-50 text-[#F37021] font-bold">
            {formatNumber(cat._count.products)} {locale === 'en' ? 'items' : 'sản phẩm'}
          </span>
        ) : (
          <span className="text-stone-400">---</span>
        ),
    },
    {
      key: 'actions',
      header: locale === 'en' ? 'Actions' : 'Thao Tác',
      stickyRight: true,
      headerClassName: 'text-right px-5 py-3.5',
      className: 'px-5 py-4 text-right whitespace-nowrap',
      render: (cat) => (
        <ActionButtons
          onEdit={() => openEditModal(cat)}
          editTitle={locale === 'en' ? 'Edit category' : 'Sửa danh mục'}
          onDelete={() => setDeletingCategory(cat)}
          deleteTitle={locale === 'en' ? 'Delete category' : 'Xóa danh mục'}
        />
      ),
    },
  ];

  return (
    <PortalShell roleMode="ADMIN">
      <AdminListShell
        header={
          <PortalPageHeader
            compact
            badge={locale === 'en' ? 'Bilingual Category Management' : 'Quản Lý Danh Mục Song Ngữ'}
            title={
              locale === 'en'
                ? 'Manage Cobi Bread Categories'
                : 'Quản Lý Danh Mục Bánh Cobi Bread'
            }
            description={
              locale === 'en'
                ? 'Organize the core bakery categories, bilingual VI/EN labels, slugs, and display order.'
                : 'Quản lý danh mục phân loại bánh chủ lực, tên song ngữ VI/EN, đường dẫn slug và thứ tự hiển thị.'
            }
            icon={<Layers className="w-6 h-6" />}
            rightSlot={
              <button
                type="button"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-[#231812] text-xs font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#F37021]' : ''}`} />
                <span>{locale === 'en' ? 'Refresh' : 'Làm mới'}</span>
              </button>
            }
            actionLabel={locale === 'en' ? 'Add Category' : 'Thêm danh mục mới'}
            actionIcon={<Plus className="w-4 h-4" />}
            onAction={openAddModal}
          />
        }
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <span className="text-xs font-bold text-stone-600">
              {locale === 'en'
                ? `Total: ${formatNumber(categoriesMeta?.total ?? filteredCategories.length)} categories`
                : `Tổng số: ${formatNumber(categoriesMeta?.total ?? filteredCategories.length)} danh mục`}
            </span>

            <div className="relative w-full sm:w-72 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  locale === 'en' ? 'Search category name or slug...' : 'Tìm tên danh mục hoặc slug...'
                }
                className="h-9 sm:h-10 w-full pl-9 pr-4 rounded-xl bg-[#F8F7F4] border border-black/5 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        }
      >
        <PortalDataTable
          fillHeight
          stickyHeader
          columns={columns}
          data={paginatedCategories}
          keyExtractor={(cat) => cat.id}
          isLoading={isLoading}
          loadingRows={5}
          emptyState={
            <EmptyState
              icon={<Layers className="w-6 h-6" />}
              title={locale === 'en' ? 'No categories found' : 'Chưa có danh mục nào khớp'}
              description={
                locale === 'en'
                  ? 'Try clearing your search query or add a new bakery category.'
                  : 'Hãy thử xóa từ khóa tìm kiếm hoặc thêm danh mục bánh mới.'
              }
            />
          }
          footer={
            <TablePagination
              currentPage={safePage}
              totalItems={categoriesMeta?.total ?? filteredCategories.length}
              pageSize={pageSize}
              totalPagesOverride={categoriesMeta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'categories' : 'danh mục'}
            />
          }
        />
      </AdminListShell>

      {/* Delete Confirmation Dialog */}
      <PortalAlertDialog
        open={Boolean(deletingCategory)}
        title={locale === 'en' ? 'Delete Category?' : 'Xác nhận xóa danh mục?'}
        subtitle={deletingCategory?.name}
        description={
          locale === 'en'
            ? 'Categories that currently contain products cannot be deleted to preserve catalog integrity.'
            : 'Nếu danh mục đang chứa sản phẩm, hệ thống sẽ từ chối xóa để bảo vệ toàn vẹn dữ liệu.'
        }
        confirmLabel={locale === 'en' ? 'Confirm Delete' : 'Xác nhận xóa'}
        isPending={deleteMutation.isPending}
        variant="danger"
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => deletingCategory && deleteMutation.mutate(deletingCategory.id)}
      />

      {/* Add / Edit Category Modal (No Parent Category Field) */}
      <PortalDialog
        open={isModalOpen}
        onOpenChange={(next) => !next && closeModal()}
        title={
          editingCategory
            ? locale === 'en'
              ? 'Edit Category'
              : 'Sửa danh mục'
            : locale === 'en'
            ? 'Add New Category'
            : 'Thêm danh mục mới'
        }
        maxWidth="md"
        formId="category-form"
        isPending={createMutation.isPending || updateMutation.isPending}
        submitLabel={locale === 'en' ? 'Save Category' : 'Lưu danh mục'}
        onCancel={closeModal}
      >
        <form id="category-form" onSubmit={handleSubmit} className="space-y-4 text-xs sm:text-sm">
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Category Name (Vietnamese) *' : 'Tên danh mục (Tiếng Việt) *'}
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="VD: Bánh Mì Kem Tươi"
              className="h-10 w-full px-3.5 rounded-xl border border-stone-300 focus:outline-none focus:border-[#F37021]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Category Name (English - nameEn)' : 'Tên danh mục (Tiếng Anh - nameEn)'}
            </label>
            <input
              type="text"
              value={formData.nameEn}
              onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
              placeholder="e.g. Fresh Cream Bread"
              className="h-10 w-full px-3.5 rounded-xl border border-stone-300 focus:outline-none focus:border-[#F37021]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Slug (auto if empty)' : 'Đường dẫn Slug (tự động nếu trống)'}
              </label>
              <input
                type="text"
                value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                placeholder="VD: banh-mi-kem-tuoi"
                className="h-10 w-full px-3.5 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Display Order' : 'Thứ tự hiển thị'}
              </label>
              <input
                type="number"
                min={0}
                value={formData.displayOrder}
                onChange={(e) =>
                  setFormData({ ...formData, displayOrder: Number(e.target.value) })
                }
                className="h-10 w-full px-3.5 rounded-xl border border-stone-300 font-semibold focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>
        </form>
      </PortalDialog>
    </PortalShell>
  );
}

export default AdminCategoriesView;
