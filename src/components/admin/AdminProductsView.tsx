'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Package,
  Plus,
  Search,
  Flame,
  Info,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import {
  AdminListShell,
  PortalPageHeader,
  PortalModal,
  PortalDataTable,
  TablePagination,
  EmptyState,
  ConfirmDialog,
  ActionButtons,
  MediaUploader,
  type DataTableColumn,
} from '@/components/common';
import { ProductQrScanner } from '@/components/admin/ProductQrScanner';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { useAuthStore } from '@/stores/auth.store';
import { categoriesApi, productsApi } from '@/services';
import {
  Category,
  CreateProductInput,
  Product,
  StorageType,
  UpdateProductInput,
} from '@/types';
import { formatVND, getStorageBadge } from '@/components/storefront/ProductCard';
import { BRAND_ASSETS } from '@/data/cobi-content';
import {
  useTranslation,
  getLocalizedProductName,
  getLocalizedCategoryName,
} from '@/i18n';
import { getApiErrorMessage } from '@/utils/error';
import { formatNumber } from '@/utils/format';
import {
  resolveCategoryIdFromQr,
  type ParsedQrProductData,
} from '@/utils/qrProductParser';
import { REALTIME_EVENTS } from '@/lib/realtimeHelpers';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';

export function AdminProductsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isHydrated } = useAuthStore();
  const { t, locale } = useTranslation();
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedStorage, setSelectedStorage] = useState<'' | StorageType>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [highlightedFields, setHighlightedFields] = useState<Record<string, boolean>>({});
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    nameEn: '',
    categoryId: '',
    price: 30000,
    wholesalePrice: '' as string | number,
    quantity: 100,
    netWeightG: 75,
    storageType: 'FRESH' as StorageType,
    shelfLifeChilledDays: 3,
    shelfLifeFrozenDays: 30,
    isB2b: false,
    ingredients: '',
    ingredientsEn: '',
    description: '',
    descriptionEn: '',
    images: [BRAND_ASSETS.heroImage] as string[],
    energyKcal: 280,
    carbsG: 32,
    proteinG: 6,
    fatG: 14,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.push('/login?redirect=/admin/products');
      return;
    }
    if (user.role !== 'ADMIN') {
      router.push(user.role === 'BRANCH_MANAGER' ? '/manager' : '/');
    }
  }, [isHydrated, user, router]);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['categories', locale],
    queryFn: () => categoriesApi.getAll(locale),
  });

  const { data: productsData, isLoading } = useQuery({
    queryKey: [
      'admin-products',
      locale,
      selectedCategory,
      selectedStorage,
      debouncedSearch,
      page,
      pageSize,
    ],
    queryFn: () =>
      productsApi.getAdminAll({
        categorySlug:
          selectedCategory && selectedCategory !== 'ALL' ? selectedCategory : undefined,
        storageType: selectedStorage || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: pageSize,
        lang: locale,
      }),
    enabled: Boolean(isHydrated && user?.role === 'ADMIN'),
  });

  useRealtimeEvent(
    [
      REALTIME_EVENTS.PRODUCT_UPDATED,
      REALTIME_EVENTS.CATEGORY_UPDATED,
      REALTIME_EVENTS.INVENTORY_UPDATED,
    ],
    () => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    { enabled: Boolean(isHydrated && user?.role === 'ADMIN') }
  );

  const products = productsData?.data || [];
  const meta = productsData?.meta;

  const createMutation = useMutation({
    mutationFn: (payload: CreateProductInput) => productsApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['home-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(
        locale === 'en'
          ? `Added product "${created.name}"!`
          : `Đã thêm sản phẩm "${created.name}" thành công!`
      );
      closeModal();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Error creating product' : 'Không thể tạo sản phẩm mới'
        )
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateProductInput }) =>
      productsApi.update(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['home-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(
        locale === 'en'
          ? `Updated product "${updated.name}"!`
          : `Đã cập nhật sản phẩm "${updated.name}"!`
      );
      closeModal();
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Error updating product' : 'Không thể cập nhật sản phẩm'
        )
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productsApi.delete(id),
    onSuccess: () => {
      if (products.length <= 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['home-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(locale === 'en' ? 'Product deleted!' : 'Đã xóa sản phẩm thành công!');
      setDeletingProduct(null);
    },
    onError: (err: unknown) => {
      toast.error(
        getApiErrorMessage(
          err,
          locale === 'en' ? 'Could not delete product' : 'Không thể xóa sản phẩm này'
        )
      );
      setDeletingProduct(null);
    },
  });

  const triggerHighlight = (keys: string[]) => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    const nextMap: Record<string, boolean> = {};
    keys.forEach((k) => {
      nextMap[k] = true;
    });
    setHighlightedFields(nextMap);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedFields({});
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleQrParsedProduct = (
    parsed: ParsedQrProductData,
    format: 'JSON' | 'PIPE' | 'BARCODE'
  ) => {
    const matchedCategoryId = resolveCategoryIdFromQr(parsed, categories);
    const touched: string[] = [];

    if (format === 'BARCODE' && parsed.sku) {
      const existing = products.find(
        (item) => item.sku.toUpperCase() === parsed.sku!.toUpperCase()
      );
      if (existing) {
        setFormData((prev) => ({
          ...prev,
          sku: existing.sku,
          name: existing.name,
          nameEn: existing.nameEn || prev.nameEn,
          categoryId: existing.categoryId || prev.categoryId,
          price: existing.price,
          quantity: existing.quantity ?? prev.quantity,
          netWeightG: existing.netWeightG,
          storageType: existing.storageType,
          shelfLifeChilledDays: existing.shelfLifeChilledDays,
          shelfLifeFrozenDays: existing.shelfLifeFrozenDays ?? prev.shelfLifeFrozenDays,
          isB2b: existing.isB2b,
          ingredients: existing.ingredients,
          ingredientsEn: existing.ingredientsEn || prev.ingredientsEn,
          description: existing.description || prev.description,
          descriptionEn: existing.descriptionEn || prev.descriptionEn,
          images: existing.images?.length ? existing.images : prev.images,
        }));
        triggerHighlight(['sku', 'name', 'categoryId', 'price', 'netWeightG', 'storageType']);
        toast.success(
          locale === 'en'
            ? `Matched existing SKU ${existing.sku} and pre-filled product details!`
            : `Đã tìm thấy mã SKU ${existing.sku} và gợi ý điền thông tin sản phẩm!`
        );
        return;
      }

      setFormData((prev) => ({ ...prev, sku: parsed.sku! }));
      triggerHighlight(['sku']);
      toast.success(
        locale === 'en'
          ? `Filled SKU code: ${parsed.sku}`
          : `Đã điền mã SKU từ máy quét: ${parsed.sku}`
      );
      return;
    }

    setFormData((prev) => {
      const next = { ...prev };
      if (parsed.sku) {
        next.sku = parsed.sku;
        touched.push('sku');
      }
      if (parsed.name) {
        next.name = parsed.name;
        touched.push('name');
      }
      if (parsed.nameEn !== undefined) {
        next.nameEn = parsed.nameEn;
        touched.push('nameEn');
      }
      if (matchedCategoryId) {
        next.categoryId = matchedCategoryId;
        touched.push('categoryId');
      }
      if (parsed.price !== undefined) {
        next.price = parsed.price;
        touched.push('price');
      }
      if (parsed.quantity !== undefined) {
        next.quantity = parsed.quantity;
        touched.push('quantity');
      }
      if (parsed.netWeightG !== undefined) {
        next.netWeightG = parsed.netWeightG;
        touched.push('netWeightG');
      }
      if (parsed.storageType) {
        next.storageType = parsed.storageType;
        touched.push('storageType');
      }
      if (parsed.shelfLifeChilledDays !== undefined) {
        next.shelfLifeChilledDays = parsed.shelfLifeChilledDays;
        touched.push('shelfLifeChilledDays');
      }
      if (parsed.shelfLifeFrozenDays !== undefined && parsed.shelfLifeFrozenDays !== null) {
        next.shelfLifeFrozenDays = parsed.shelfLifeFrozenDays;
        touched.push('shelfLifeFrozenDays');
      }
      if (parsed.isB2b !== undefined) {
        next.isB2b = parsed.isB2b;
      }
      if (parsed.ingredients !== undefined) {
        next.ingredients = parsed.ingredients;
        touched.push('ingredients');
      }
      if (parsed.ingredientsEn !== undefined) {
        next.ingredientsEn = parsed.ingredientsEn;
        touched.push('ingredientsEn');
      }
      if (parsed.description !== undefined) {
        next.description = parsed.description;
        touched.push('description');
      }
      if (parsed.descriptionEn !== undefined) {
        next.descriptionEn = parsed.descriptionEn;
        touched.push('descriptionEn');
      }
      return next;
    });

    triggerHighlight(touched);
    toast.success(
      locale === 'en'
        ? `Auto-filled ${touched.length} field(s) from QR (${format})!`
        : `Đã tự động điền ${touched.length} trường từ mã QR (${format})!`
    );
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setHighlightedFields({});
    setFormData({
      sku: `CB-${Date.now().toString().slice(-6)}`,
      name: '',
      nameEn: '',
      categoryId: categories[0]?.id || '',
      price: 30000,
      wholesalePrice: '',
      quantity: 100,
      netWeightG: 75,
      storageType: 'FRESH',
      shelfLifeChilledDays: 3,
      shelfLifeFrozenDays: 30,
      isB2b: false,
      ingredients: 'Bột mì, sữa tươi, bơ lạt, men tự nhiên, đường, muối.',
      ingredientsEn: 'Wheat flour, fresh milk, unsalted butter, natural yeast, sugar, salt.',
      description: '',
      descriptionEn: '',
      images: [BRAND_ASSETS.heroImage],
      energyKcal: 280,
      carbsG: 32,
      proteinG: 6,
      fatG: 14,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setHighlightedFields({});
    setFormData({
      sku: p.sku,
      name: p.name,
      nameEn: p.nameEn || '',
      categoryId: p.categoryId,
      price: p.price,
      wholesalePrice:
        typeof p.wholesalePrice === 'number' && Number.isFinite(p.wholesalePrice)
          ? p.wholesalePrice
          : '',
      quantity: p.quantity ?? 100,
      netWeightG: p.netWeightG,
      storageType: p.storageType,
      shelfLifeChilledDays: p.shelfLifeChilledDays,
      shelfLifeFrozenDays: p.shelfLifeFrozenDays ?? 0,
      isB2b: p.isB2b,
      ingredients: p.ingredients,
      ingredientsEn: p.ingredientsEn || '',
      description: p.description || '',
      descriptionEn: p.descriptionEn || '',
      images: p.images?.length ? p.images : [BRAND_ASSETS.heroImage],
      energyKcal: p.nutritionJson?.energyKcal ?? 280,
      carbsG: p.nutritionJson?.carbsG ?? 32,
      proteinG: p.nutritionJson?.proteinG ?? 6,
      fatG: p.nutritionJson?.fatG ?? 14,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProduct(null);
    setHighlightedFields({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: CreateProductInput = {
      sku: formData.sku.trim().toUpperCase(),
      name: formData.name.trim(),
      nameEn: formData.nameEn.trim() || undefined,
      categoryId: formData.categoryId,
      price: Number(formData.price),
      wholesalePrice:
        formData.wholesalePrice === '' ||
        formData.wholesalePrice === null ||
        formData.wholesalePrice === undefined
          ? null
          : Number(formData.wholesalePrice),
      quantity: Number(formData.quantity),
      netWeightG: Number(formData.netWeightG),
      storageType: formData.storageType,
      shelfLifeChilledDays: Number(formData.shelfLifeChilledDays),
      shelfLifeFrozenDays:
        formData.storageType === 'FROZEN' ? Number(formData.shelfLifeFrozenDays) : null,
      isB2b: Boolean(formData.isB2b),
      ingredients: formData.ingredients.trim(),
      ingredientsEn: formData.ingredientsEn.trim() || undefined,
      description: formData.description.trim() || undefined,
      descriptionEn: formData.descriptionEn.trim() || undefined,
      images: formData.images.length > 0 ? formData.images : [BRAND_ASSETS.heroImage],
      nutritionJson: {
        energyKcal: Number(formData.energyKcal),
        carbsG: Number(formData.carbsG),
        proteinG: Number(formData.proteinG),
        fatG: Number(formData.fatG),
      },
    };

    if (editingProduct) {
      updateMutation.mutate({ id: editingProduct.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const columns: DataTableColumn<Product>[] = [
    {
      key: 'product',
      header: locale === 'en' ? 'Product (VI / EN)' : 'Sản Phẩm (VI / EN)',
      className: 'px-4 py-3.5',
      render: (p) => (
        <div className="flex items-center gap-3">
          <img
            src={p.images?.[0] || BRAND_ASSETS.heroImage}
            alt={p.name}
            className="w-11 h-11 rounded-xl object-cover shrink-0 bg-stone-100 border border-stone-200"
          />
          <div className="min-w-0">
            <Link
              href={`/products/${p.slug}`}
              target="_blank"
              className="font-bold text-[#231812] hover:text-[#F37021] transition-colors line-clamp-1 block"
            >
              {getLocalizedProductName(p, locale)}
            </Link>
            {p.nameEn && (
              <span className="text-[11px] text-[#F37021] font-medium block line-clamp-1">
                EN: {p.nameEn}
              </span>
            )}
            <span className="text-[10px] text-stone-400 font-mono block">/{p.slug}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'sku',
      header: 'SKU',
      className: 'px-4 py-3.5 font-mono text-xs font-semibold text-stone-700 whitespace-nowrap',
      render: (p) => p.sku,
    },
    {
      key: 'category',
      header: locale === 'en' ? 'Category' : 'Danh Mục',
      className: 'px-4 py-3.5 text-xs whitespace-nowrap',
      render: (p) => (
        <span className="px-2.5 py-1 rounded-md bg-stone-100 text-stone-800 font-medium">
          {getLocalizedCategoryName(p.category, locale)}
        </span>
      ),
    },
    {
      key: 'price',
      header: locale === 'en' ? 'Price (Retail / B2B)' : 'Giá Bán / Giá Sỉ',
      headerClassName: 'text-right px-4 py-3.5',
      className: 'px-4 py-3.5 text-right tabular-nums whitespace-nowrap',
      render: (p) => {
        const b2bVal = p.effectiveWholesalePrice ?? p.wholesalePrice;
        return (
          <div>
            <span className="font-black text-[#F37021] block">{formatVND(p.price)}</span>
            {typeof b2bVal === 'number' && b2bVal >= 0 && (
              <span className="text-[11px] font-bold text-indigo-700 block">
                {t.b2bRevenue.wholesaleBadge}: {formatVND(b2bVal)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'quantity',
      header: locale === 'en' ? 'Quantity' : 'Số Lượng',
      headerClassName: 'text-right px-4 py-3.5',
      className: 'px-4 py-3.5 text-right whitespace-nowrap',
      render: (p) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums bg-emerald-50 text-emerald-800 border border-emerald-200">
          {formatNumber(p.quantity ?? 0)}
        </span>
      ),
    },
    {
      key: 'weight',
      header: locale === 'en' ? 'Weight' : 'Khối Lượng',
      className: 'px-4 py-3.5 text-xs text-stone-700 font-mono whitespace-nowrap',
      render: (p) => `${formatNumber(p.netWeightG)}g`,
    },
    {
      key: 'storage',
      header: locale === 'en' ? 'Storage' : 'Bảo Quản',
      className: 'px-4 py-3.5 whitespace-nowrap',
      render: (p) => {
        const storageInfo = getStorageBadge(p.storageType, locale);
        return (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${storageInfo.className}`}
          >
            {storageInfo.icon}
            <span>{storageInfo.label}</span>
          </span>
        );
      },
    },
    {
      key: 'channel',
      header: locale === 'en' ? 'Channel' : 'Kênh',
      className: 'px-4 py-3.5 whitespace-nowrap',
      render: (p) =>
        p.isB2b ? (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 uppercase">
            B2B
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-600">
            B2C
          </span>
        ),
    },
    {
      key: 'actions',
      header: locale === 'en' ? 'Actions' : 'Thao Tác',
      headerClassName: 'text-right px-4 py-3.5',
      className: 'px-4 py-3.5 text-right whitespace-nowrap',
      render: (p) => (
        <ActionButtons
          onEdit={() => openEditModal(p)}
          editTitle={locale === 'en' ? 'Edit product' : 'Sửa sản phẩm'}
          onDelete={() => setDeletingProduct(p)}
          deleteTitle={locale === 'en' ? 'Delete product' : 'Xóa sản phẩm'}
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
            badge={locale === 'en' ? 'Bilingual Product Catalog' : 'Danh Mục Sản Phẩm Song Ngữ'}
            title={
              locale === 'en'
                ? 'Manage Cobi Bread Products'
                : 'Quản Lý Sản Phẩm Bánh Cobi Bread'
            }
            description={
              locale === 'en'
                ? 'Configure VI/EN product names, quantity, storage temperature, shelf life, ingredients & nutrition facts.'
                : 'Quản lý tên bánh VI/EN, số lượng, nhiệt độ bảo quản, khối lượng tịnh, thành phần và bảng dinh dưỡng.'
            }
            icon={<Package className="w-6 h-6" />}
            actionLabel={locale === 'en' ? 'Add New Product' : 'Thêm sản phẩm mới'}
            actionIcon={<Plus className="w-4 h-4" />}
            onAction={openAddModal}
          />
        }
        toolbar={
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-black/5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: '' as const, label: locale === 'en' ? 'All Temps' : 'Tất cả bảo quản' },
                { id: 'FRESH' as const, label: locale === 'en' ? 'Fresh 0-10°C' : 'Bánh tươi 0-10°C' },
                {
                  id: 'FROZEN' as const,
                  label: locale === 'en' ? 'Frozen -18°C' : 'Đông lạnh -18°C',
                },
                { id: 'AMBIENT' as const, label: locale === 'en' ? 'Ambient' : 'Nhiệt độ thường' },
              ].map((pill) => (
                <button
                  key={pill.id || 'ALL'}
                  type="button"
                  onClick={() => {
                    setSelectedStorage(pill.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    selectedStorage === pill.id
                      ? 'bg-[#231812] text-white'
                      : 'bg-[#F8F7F4] text-stone-600 hover:text-[#231812]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}

              <div className="w-full sm:w-52">
                <Select
                  value={selectedCategory}
                  onValueChange={(val) => {
                    setSelectedCategory(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter by category" className="h-9 bg-[#F8F7F4]">
                    <SelectValue
                      placeholder={locale === 'en' ? 'All Categories' : 'Tất cả danh mục'}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">
                      {locale === 'en' ? 'All Categories' : 'Tất cả danh mục'}
                    </SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.slug}>
                        {getLocalizedCategoryName(c, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  locale === 'en' ? 'Search name or SKU...' : 'Tìm theo tên bánh hoặc mã SKU...'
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
          data={products}
          keyExtractor={(p) => p.id}
          isLoading={isLoading}
          loadingRows={5}
          emptyState={
            <EmptyState
              icon={<Package className="w-6 h-6" />}
              title={
                locale === 'en'
                  ? 'No products match the active filter'
                  : 'Không tìm thấy sản phẩm nào khớp bộ lọc'
              }
              description={
                locale === 'en'
                  ? 'Try switching the temperature filter, category, or search term.'
                  : 'Hãy thử đổi bộ lọc bảo quản, danh mục hoặc xóa từ khóa tìm kiếm.'
              }
            />
          }
          footer={
            <TablePagination
              currentPage={meta?.page ?? page}
              totalItems={meta?.total ?? products.length}
              pageSize={pageSize}
              totalPagesOverride={meta?.totalPages}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              itemLabel={locale === 'en' ? 'products' : 'sản phẩm'}
            />
          }
        />
      </AdminListShell>

      {/* Delete Product ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(deletingProduct)}
        title={locale === 'en' ? 'Delete Product?' : 'Xác nhận xóa sản phẩm?'}
        subtitle={deletingProduct?.name}
        description={
          locale === 'en'
            ? 'Are you sure you want to remove this product from the Cobi Bread catalog?'
            : 'Bạn có chắc chắn muốn xóa sản phẩm này khỏi danh mục bánh Cobi Bread?'
        }
        confirmLabel={locale === 'en' ? 'Confirm Delete' : 'Xác nhận xóa'}
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => setDeletingProduct(null)}
        onConfirm={() => deletingProduct && deleteMutation.mutate(deletingProduct.id)}
      />

      {/* Add / Edit Product Modal (Aligned Labels & Shadcn Select & Media Upload) */}
      <PortalModal
        open={isModalOpen}
        onOpenChange={(next) => !next && closeModal()}
        title={
          editingProduct
            ? locale === 'en'
              ? 'Edit Product Details'
              : 'Chỉnh Sửa Sản Phẩm Bánh'
            : locale === 'en'
            ? 'Add New Product'
            : 'Thêm Sản Phẩm Bánh Mới'
        }
        icon={<Package className="w-4 h-4" />}
        maxWidth="md"
        formId="product-form"
        isPending={createMutation.isPending || updateMutation.isPending}
        submitLabel={
          editingProduct
            ? locale === 'en'
              ? 'Save Product'
              : 'Lưu cập nhật'
            : locale === 'en'
            ? 'Create Product'
            : 'Tạo sản phẩm'
        }
        onCancel={closeModal}
      >
        <ProductQrScanner onParsedProduct={handleQrParsedProduct} />

        <form id="product-form" onSubmit={handleSubmit} className="space-y-4 text-xs sm:text-sm">
          {/* Row 1: SKU + Vietnamese Name */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'SKU Code *' : 'Mã SKU *'}
              </label>
              <input
                type="text"
                required
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                placeholder="CB-001"
                className={`h-10 w-full px-3 rounded-xl border font-mono text-xs uppercase transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.sku
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Product Name (Vietnamese) *' : 'Tên sản phẩm (Tiếng Việt) *'}
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="VD: Bánh Mì Kem Tươi Phô Mai"
                className={`h-10 w-full px-3 rounded-xl border transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.name
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>
          </div>

          {/* Row 2: English Name */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
              {locale === 'en'
                ? 'Product Name (English - nameEn)'
                : 'Tên sản phẩm tiếng Anh (nameEn)'}
            </label>
            <input
              type="text"
              value={formData.nameEn}
              onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
              placeholder="e.g. Cheese Fresh Cream Bread 75g"
              className={`h-10 w-full px-3 rounded-xl border transition-all focus:outline-none focus:border-[#F37021] ${
                highlightedFields.nameEn
                  ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                  : 'border-stone-300'
              }`}
            />
          </div>

          {/* Row 3: Category + Price + Quantity + Weight (Aligned 1-line labels with items-end) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Category *' : 'Danh mục *'}
              </label>
              <Select
                value={formData.categoryId || categories[0]?.id || ''}
                onValueChange={(val) => setFormData({ ...formData, categoryId: val })}
              >
                <SelectTrigger
                  aria-label="Select product category"
                  className={
                    highlightedFields.categoryId
                      ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                      : undefined
                  }
                >
                  <SelectValue
                    placeholder={
                      locale === 'en' ? '-- Select category --' : '-- Chọn danh mục --'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {getLocalizedCategoryName(c, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Price (VND) *' : 'Giá bán (VND) *'}
              </label>
              <input
                type="number"
                required
                min={0}
                step={1000}
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                className={`h-10 w-full px-3 rounded-xl border font-semibold transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.price
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Quantity *' : 'Số lượng *'}
              </label>
              <input
                type="number"
                required
                min={0}
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                className={`h-10 w-full px-3 rounded-xl border font-semibold transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.quantity
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Weight (g) *' : 'Trọng lượng (g) *'}
              </label>
              <input
                type="number"
                required
                min={1}
                value={formData.netWeightG}
                onChange={(e) =>
                  setFormData({ ...formData, netWeightG: Number(e.target.value) })
                }
                className={`h-10 w-full px-3 rounded-xl border transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.netWeightG
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>
          </div>

          {/* Row 4: Storage Condition (Shadcn Select) + Chilled Shelf Life + Frozen Shelf Life */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Storage Condition *' : 'Điều kiện bảo quản *'}
              </label>
              <Select
                value={formData.storageType}
                onValueChange={(val) =>
                  setFormData({ ...formData, storageType: val as StorageType })
                }
              >
                <SelectTrigger
                  aria-label="Select storage condition"
                  className={
                    highlightedFields.storageType
                      ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                      : undefined
                  }
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FRESH">
                    {locale === 'en' ? 'Fresh 0-10°C (FRESH)' : 'Bánh tươi 0-10°C (FRESH)'}
                  </SelectItem>
                  <SelectItem value="FROZEN">
                    {locale === 'en' ? 'Frozen -18°C (FROZEN)' : 'Đông lạnh -18°C (FROZEN)'}
                  </SelectItem>
                  <SelectItem value="AMBIENT">
                    {locale === 'en' ? 'Ambient (AMBIENT)' : 'Nhiệt độ thường (AMBIENT)'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Chilled Shelf Life (days) *' : 'Hạn dùng mát (ngày) *'}
              </label>
              <input
                type="number"
                min={0}
                required
                value={formData.shelfLifeChilledDays}
                onChange={(e) =>
                  setFormData({ ...formData, shelfLifeChilledDays: Number(e.target.value) })
                }
                className={`h-10 w-full px-3 rounded-xl border transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.shelfLifeChilledDays
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5 truncate">
                {locale === 'en' ? 'Frozen Shelf Life (days)' : 'Hạn dùng đông (ngày)'}
              </label>
              <input
                type="number"
                min={0}
                disabled={formData.storageType !== 'FROZEN'}
                value={formData.shelfLifeFrozenDays}
                onChange={(e) =>
                  setFormData({ ...formData, shelfLifeFrozenDays: Number(e.target.value) })
                }
                className={`h-10 w-full px-3 rounded-xl border disabled:bg-stone-100 transition-all focus:outline-none focus:border-[#F37021] ${
                  highlightedFields.shelfLifeFrozenDays
                    ? 'border-[#F37021] ring-2 ring-[#F37021]/30 bg-orange-50/50'
                    : 'border-stone-300'
                }`}
              />
            </div>
          </div>

          {/* Row 5: B2B Checkbox + Optional Wholesale Price */}
          <div className="p-3.5 rounded-xl bg-[#F8F7F4] border border-black/5 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="isB2b"
                checked={formData.isB2b}
                onChange={(e) => setFormData({ ...formData, isB2b: e.target.checked })}
                className="w-4 h-4 rounded text-[#F37021]"
              />
              <label htmlFor="isB2b" className="cursor-pointer">
                <strong className="text-[#231812] block text-xs">
                  {locale === 'en' ? 'B2B Wholesale Product' : 'Sản phẩm phân phối sỉ B2B'}
                </strong>
                <span className="text-[11px] text-stone-500">
                  {locale === 'en'
                    ? 'Mark if this item is supplied for cafes, hotels, and restaurant chains.'
                    : 'Đánh dấu nếu sản phẩm dùng cho kênh nhà hàng, khách sạn, chuỗi cà phê.'}
                </span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-900 uppercase mb-1 truncate">
                {t.b2bRevenue.adminWholesalePriceField}
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={formData.wholesalePrice}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    wholesalePrice: e.target.value === '' ? '' : Number(e.target.value),
                  })
                }
                placeholder={locale === 'en' ? 'Auto -15% if blank' : 'Tự động -15% nếu để trống'}
                className="h-9 w-full px-3 rounded-xl border border-indigo-200 bg-white font-semibold text-xs focus:outline-none focus:border-indigo-600"
              />
              <span className="text-[10px] text-stone-500 block mt-0.5">
                {t.b2bRevenue.adminWholesalePriceHint}
              </span>
            </div>
          </div>

          {/* Row 6: Multi-media Uploader (Photos & Videos via POST /uploads/media + Manual URL) */}
          <div>
            <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
              {locale === 'en' ? 'Product Photos & Videos' : 'Hình Ảnh & Video Sản Phẩm'}
            </label>
            <MediaUploader
              value={formData.images}
              onChange={(urls) => setFormData({ ...formData, images: urls })}
            />
          </div>

          {/* Row 7: Ingredients VI / EN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en'
                  ? 'Ingredients & Allergens (VI) *'
                  : 'Thành phần nguyên liệu & Dị ứng (VI) *'}
              </label>
              <textarea
                required
                rows={2}
                value={formData.ingredients}
                onChange={(e) => setFormData({ ...formData, ingredients: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en'
                  ? 'Ingredients (English - ingredientsEn)'
                  : 'Thành phần tiếng Anh (ingredientsEn)'}
              </label>
              <textarea
                rows={2}
                value={formData.ingredientsEn}
                onChange={(e) => setFormData({ ...formData, ingredientsEn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>

          {/* Row 8: Description VI / EN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en' ? 'Description (VI)' : 'Mô tả sản phẩm (VI)'}
              </label>
              <textarea
                rows={2}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 uppercase mb-1.5">
                {locale === 'en'
                  ? 'Description (English - descriptionEn)'
                  : 'Mô tả tiếng Anh (descriptionEn)'}
              </label>
              <textarea
                rows={2}
                value={formData.descriptionEn}
                onChange={(e) => setFormData({ ...formData, descriptionEn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#F37021]"
              />
            </div>
          </div>

          {/* Row 9: Nutrition Facts */}
          <div className="p-4 rounded-2xl bg-[#F8F7F4] border border-black/5 space-y-3">
            <span className="text-xs font-bold text-[#231812] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#F37021]" />
              {locale === 'en' ? 'Nutrition Facts (per serving)' : 'Chỉ số dinh dưỡng (trên 1 khẩu phần)'}
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1 truncate">
                  Calories (kcal)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.energyKcal}
                  onChange={(e) =>
                    setFormData({ ...formData, energyKcal: Number(e.target.value) })
                  }
                  className="h-9 w-full px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1 truncate">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.carbsG}
                  onChange={(e) => setFormData({ ...formData, carbsG: Number(e.target.value) })}
                  className="h-9 w-full px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1 truncate">
                  Protein (g)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.proteinG}
                  onChange={(e) =>
                    setFormData({ ...formData, proteinG: Number(e.target.value) })
                  }
                  className="h-9 w-full px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1 truncate">
                  Fat (g)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.fatG}
                  onChange={(e) => setFormData({ ...formData, fatG: Number(e.target.value) })}
                  className="h-9 w-full px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                />
              </div>
            </div>

            <p className="text-[11px] text-stone-500 flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-stone-400" />
              <span>
                {locale === 'en'
                  ? 'Displayed automatically on the storefront Product Detail nutrition table.'
                  : 'Hiển thị tự động trên bảng Nutrition Facts ở trang chi tiết bánh.'}
              </span>
            </p>
          </div>
        </form>
      </PortalModal>
    </PortalShell>
  );
}

export default AdminProductsView;
