import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { analyticsService } from '@/services/analyticsService';
import { categoryService } from '@/services/categoryService';
import { orderService } from '@/services/orderService';
import { productService } from '@/services/productService';
import { uploadService } from '@/services/uploadService';
import { userService } from '@/services/userService';
import { useCartStore } from '@/stores/cart.store';
import {
  getDefaultAddress,
  normalizeAddresses,
  removeAddress,
  setDefaultAddress,
  upsertAddress,
} from '@/utils/address';
import type { OrderItem } from '@/types/order';
import type { User } from '@/types/user';

describe('Customer UX Services, Portal Category/User/Upload Services & Cart Store Tests', () => {
  beforeEach(() => {
    useCartStore.setState({ items: [], isOpen: false });
  });

  it('analyticsService.trackVisit posts to /analytics/track-visit and returns { ok: true }', async () => {
    let calledUrl = '';
    let calledPayload: unknown = null;
    const origPost = api.post;
    api.post = (async (url: string, data?: unknown) => {
      calledUrl = url;
      calledPayload = data;
      return { data: { ok: true } };
    }) as typeof api.post;

    try {
      const res = await analyticsService.trackVisit({
        path: '/products',
        sessionId: 'sess-123',
        locale: 'vi',
      });
      assert.equal(calledUrl, API_ENDPOINTS.ANALYTICS.TRACK_VISIT);
      assert.deepEqual(calledPayload, {
        path: '/products',
        sessionId: 'sess-123',
        locale: 'vi',
      });
      assert.deepEqual(res, { ok: true });
    } finally {
      api.post = origPost;
    }
  });

  it('analyticsService.trackVisit catches network errors silently and returns { ok: false }', async () => {
    const origPost = api.post;
    api.post = (async () => {
      throw new Error('Network disconnected');
    }) as typeof api.post;

    try {
      const res = await analyticsService.trackVisit({
        path: '/',
        sessionId: 'sess-err',
      });
      assert.deepEqual(res, { ok: false });
    } finally {
      api.post = origPost;
    }
  });

  it('userService.getMyProfile and updateMyProfile call /users/me/profile', async () => {
    const mockUser: User = {
      id: 'u-1',
      email: 'customer@cobibread.com',
      fullName: 'Nguyen Van A',
      phone: '0909123456',
      role: 'CUSTOMER',
      addresses: [
        {
          id: 'addr-1',
          label: 'Nhà riêng',
          recipientName: 'Nguyen Van A',
          phone: '0909123456',
          address: '123 Nguyễn Lương Bằng, Quận 7, TP.HCM',
          isDefault: true,
        },
      ],
    };

    const origGet = api.get;
    const origPatch = api.patch;
    let patchedUrl = '';
    let patchedBody: unknown = null;

    api.get = (async (url: string) => {
      assert.equal(url, API_ENDPOINTS.USERS.ME_PROFILE);
      return { data: mockUser };
    }) as typeof api.get;

    api.patch = (async (url: string, body?: unknown) => {
      patchedUrl = url;
      patchedBody = body;
      return {
        data: {
          ...mockUser,
          ...(body as Record<string, unknown>),
        },
      };
    }) as typeof api.patch;

    try {
      const profile = await userService.getMyProfile();
      assert.equal(profile.fullName, 'Nguyen Van A');
      assert.equal(profile.addresses?.length, 1);

      const updated = await userService.updateMyProfile({
        fullName: 'Nguyen Van B',
        phone: '0912345678',
      });
      assert.equal(patchedUrl, API_ENDPOINTS.USERS.ME_PROFILE);
      assert.deepEqual(patchedBody, {
        fullName: 'Nguyen Van B',
        phone: '0912345678',
      });
      assert.equal(updated.fullName, 'Nguyen Van B');
    } finally {
      api.get = origGet;
      api.patch = origPatch;
    }
  });

  it('userService handles real GET /users (array or paginated object) and CRUD/status/branch endpoints', async () => {
    const origGet = api.get;
    const origPost = api.post;
    const origPatch = api.patch;
    const origDelete = api.delete;

    const sampleUsers: User[] = [
      {
        id: 'u-admin',
        email: 'admin@cobibread.com',
        fullName: 'HQ Admin',
        role: 'ADMIN',
        isActive: true,
      },
      {
        id: 'u-mgr',
        email: 'manager.q7@cobibread.com',
        fullName: 'Manager Q7',
        role: 'BRANCH_MANAGER',
        branchId: 'b-q7',
        isActive: true,
      },
    ];

    let getReturnWrapped = false;
    let lastUrl = '';
    let lastPayload: Record<string, unknown> = {};

    api.get = (async (url: string) => {
      lastUrl = url;
      return {
        data: getReturnWrapped ? { data: sampleUsers, meta: { total: 2 } } : sampleUsers,
      };
    }) as typeof api.get;

    api.post = (async (url: string, body?: unknown) => {
      lastUrl = url;
      lastPayload = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'u-new',
          isActive: true,
          ...(body as Record<string, unknown>),
        },
      };
    }) as typeof api.post;

    api.patch = (async (url: string, body?: unknown) => {
      lastUrl = url;
      lastPayload = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'u-mgr',
          email: 'manager.q7@cobibread.com',
          fullName: 'Manager Q7',
          role: 'BRANCH_MANAGER',
          ...(body as Record<string, unknown>),
        },
      };
    }) as typeof api.patch;

    api.delete = (async (url: string) => {
      lastUrl = url;
      return { data: { message: 'Deleted user' } };
    }) as typeof api.delete;

    try {
      const directList = await userService.getAll();
      assert.equal(lastUrl, '/users');
      assert.equal(directList.length, 2);

      getReturnWrapped = true;
      const wrappedList = await userService.getAll({ role: 'BRANCH_MANAGER' });
      assert.equal(wrappedList.length, 2);
      assert.equal(wrappedList[1].branchId, 'b-q7');

      const created = await userService.create({
        fullName: 'Manager Aeon',
        email: 'manager.aeon@cobibread.com',
        password: 'Password123!',
        role: 'BRANCH_MANAGER',
        branchId: 'b-aeon',
      });
      assert.equal(lastUrl, '/users');
      assert.equal(created.email, 'manager.aeon@cobibread.com');
      assert.equal(lastPayload.branchId, 'b-aeon');

      const statusRes = await userService.updateStatus('u-mgr', false);
      assert.equal(lastUrl, '/users/u-mgr/status');
      assert.deepEqual(lastPayload, { isActive: false });
      assert.equal(statusRes.isActive, false);

      const branchRes = await userService.assignBranch('u-mgr', {
        branchId: 'b-hn',
        role: 'BRANCH_MANAGER',
      });
      assert.equal(lastUrl, '/users/u-mgr/branch');
      assert.deepEqual(lastPayload, { branchId: 'b-hn', role: 'BRANCH_MANAGER' });
      assert.equal(branchRes.branchId, 'b-hn');

      const delRes = await userService.delete('u-mgr');
      assert.equal(lastUrl, '/users/u-mgr');
      assert.equal(delRes.message, 'Deleted user');
    } finally {
      api.get = origGet;
      api.post = origPost;
      api.patch = origPatch;
      api.delete = origDelete;
    }
  });

  it('categoryService operates on flat categories without parentId', async () => {
    const origGet = api.get;
    const origPost = api.post;
    const origPatch = api.patch;
    const origDelete = api.delete;

    let postedPayload: Record<string, unknown> = {};
    let patchedPayload: Record<string, unknown> = {};

    api.get = (async () => ({
      data: [
        {
          id: 'cat-1',
          name: 'Bánh Mì Kem Tươi',
          nameEn: 'Fresh Cream Bread',
          slug: 'banh-mi-kem-tuoi',
          displayOrder: 1,
        },
      ],
    })) as typeof api.get;

    api.post = (async (_url: string, body?: unknown) => {
      postedPayload = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'cat-2',
          slug: 'pocket-toast',
          displayOrder: 2,
          ...(body as Record<string, unknown>),
        },
      };
    }) as typeof api.post;

    api.patch = (async (_url: string, body?: unknown) => {
      patchedPayload = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'cat-2',
          name: 'Bánh Mì Pocket Toast',
          slug: 'pocket-toast',
          displayOrder: 3,
          ...(body as Record<string, unknown>),
        },
      };
    }) as typeof api.patch;

    api.delete = (async () => ({
      data: { message: 'Category deleted' },
    })) as typeof api.delete;

    try {
      const list = await categoryService.getAll('vi');
      assert.equal(list.length, 1);
      assert.equal('parentId' in list[0], false);

      const created = await categoryService.create({
        name: 'Pocket Toast',
        nameEn: 'Pocket Toast',
        slug: 'pocket-toast',
        displayOrder: 2,
      });
      assert.equal('parentId' in postedPayload, false);
      assert.equal(created.name, 'Pocket Toast');

      const updated = await categoryService.update('cat-2', {
        name: 'Bánh Mì Pocket Toast',
        displayOrder: 3,
      });
      assert.equal('parentId' in patchedPayload, false);
      assert.equal(updated.displayOrder, 3);

      const deleted = await categoryService.delete('cat-2');
      assert.equal(deleted.message, 'Category deleted');
    } finally {
      api.get = origGet;
      api.post = origPost;
      api.patch = origPatch;
      api.delete = origDelete;
    }
  });

  it('uploadService.uploadMedia posts multipart FormData to /uploads/media', async () => {
    const origPost = api.post;
    let calledUrl = '';
    api.post = (async (url: string) => {
      calledUrl = url;
      return {
        data: {
          url: '/uploads/croissant.png',
          filename: 'croissant.png',
        },
      };
    }) as typeof api.post;

    try {
      const fakeFile = new File(['binary'], 'croissant.png', { type: 'image/png' });
      const uploaded = await uploadService.uploadMedia(fakeFile);
      assert.equal(calledUrl, API_ENDPOINTS.UPLOADS.MEDIA);
      assert.equal(uploaded.url, '/uploads/croissant.png');
    } finally {
      api.post = origPost;
    }
  });

  it('orderService.create submits order without requiring branchId and orderService.assignBranch assigns branch', async () => {
    const origPost = api.post;
    const origPatch = api.patch;
    let postedUrl = '';
    let postedPayload: Record<string, unknown> | null = null;
    let patchedUrl = '';
    let patchedPayload: Record<string, unknown> | null = null;

    api.post = (async (url: string, data?: unknown) => {
      postedUrl = url;
      postedPayload = data as Record<string, unknown>;
      return {
        data: {
          id: 'ord-new-1',
          orderCode: 'CB-2026-0001',
          branchId: null,
          status: 'PENDING',
          totalAmount: 90000,
          ...(data as Record<string, unknown>),
        },
      };
    }) as typeof api.post;

    api.patch = (async (url: string, data?: unknown) => {
      patchedUrl = url;
      patchedPayload = data as Record<string, unknown>;
      return {
        data: {
          id: 'ord-new-1',
          orderCode: 'CB-2026-0001',
          branchId: 'branch-q7',
          status: 'PENDING',
        },
      };
    }) as typeof api.patch;

    try {
      const created = await orderService.create({
        items: [{ productId: 'prod-1', quantity: 2 }],
        paymentMethod: 'COD',
        deliveryType: 'EXPRESS_NOW',
        shippingAddress: {
          recipientName: 'Khách Hàng Cobi',
          phone: '0909888777',
          address: '102 Nguyễn Văn Linh, Quận 7, TP.HCM',
        },
      });

      assert.equal(postedUrl, API_ENDPOINTS.ORDERS.BASE);
      assert.equal('branchId' in (postedPayload || {}), false);
      assert.equal(created.branchId, null);

      const assigned = await orderService.assignBranch('ord-new-1', 'branch-q7');
      assert.equal(patchedUrl, '/orders/ord-new-1/assign-branch');
      assert.deepEqual(patchedPayload, { branchId: 'branch-q7' });
      assert.equal(assigned.branchId, 'branch-q7');
    } finally {
      api.post = origPost;
      api.patch = origPatch;
    }
  });

  it('productService.create and productService.update persist product quantity field', async () => {
    const origPost = api.post;
    const origPatch = api.patch;
    let createdPayload: Record<string, unknown> = {};
    let updatedPayload: Record<string, unknown> = {};

    api.post = (async (_url: string, data?: unknown) => {
      createdPayload = data as Record<string, unknown>;
      return {
        data: {
          id: 'p-100',
          ...(data as Record<string, unknown>),
        },
      };
    }) as typeof api.post;

    api.patch = (async (_url: string, data?: unknown) => {
      updatedPayload = data as Record<string, unknown>;
      return {
        data: {
          id: 'p-100',
          ...(data as Record<string, unknown>),
        },
      };
    }) as typeof api.patch;

    try {
      const created = await productService.create({
        sku: 'CB-QTY-01',
        name: 'Bánh Mì Kem Tươi',
        categoryId: 'cat-1',
        price: 35000,
        quantity: 120,
        netWeightG: 75,
        storageType: 'FRESH',
        shelfLifeChilledDays: 3,
        ingredients: 'Bột mì, kem tươi',
      });
      assert.equal(createdPayload?.quantity, 120);
      assert.equal(created.quantity, 120);

      const updated = await productService.update('p-100', { quantity: 250 });
      assert.equal(updatedPayload?.quantity, 250);
      assert.equal(updated.quantity, 250);
    } finally {
      api.post = origPost;
      api.patch = origPatch;
    }
  });

  it('AddressBook helpers manage default address, upsert, and removal deterministically', () => {
    const initial = normalizeAddresses([]);
    assert.equal(initial.length, 0);
    assert.equal(getDefaultAddress(initial), null);

    const afterFirst = upsertAddress(initial, {
      label: 'Nhà riêng',
      recipientName: 'Khách Hàng A',
      phone: '0909111222',
      address: 'Số 2 Đường số 8, Tân Phú, Quận 7',
      isDefault: false,
    });
    assert.equal(afterFirst.length, 1);
    assert.equal(afterFirst[0].isDefault, true);

    const afterSecond = upsertAddress(afterFirst, {
      label: 'Văn phòng',
      recipientName: 'Khách Hàng B',
      phone: '0909333444',
      address: '45 Đồng Khởi, Quận 1, TP.HCM',
      isDefault: true,
    });
    assert.equal(afterSecond.length, 2);
    assert.equal(afterSecond[0].isDefault, false);
    assert.equal(afterSecond[1].isDefault, true);

    const switched = setDefaultAddress(afterSecond, afterSecond[0].id);
    assert.equal(getDefaultAddress(switched)?.id, afterSecond[0].id);

    const afterRemove = removeAddress(switched, afterSecond[0].id);
    assert.equal(afterRemove.length, 1);
    assert.equal(afterRemove[0].isDefault, true);
  });

  it('useCartStore.reorderItems adds all order items into cart without branch dependency', () => {
    const orderItems: OrderItem[] = [
      {
        id: 'oi-1',
        orderId: 'ord-1',
        productId: 'prod-1',
        quantity: 2,
        unitPrice: 45000,
        product: {
          id: 'prod-1',
          name: 'Bánh Mì Shokupan',
          nameEn: 'Classic Shokupan',
          sku: 'CB-001',
          slug: 'shokupan-classic',
          price: 45000,
          storageType: 'FRESH',
          images: ['/cobi/products/shokupan.png'],
        },
      },
      {
        id: 'oi-2',
        orderId: 'ord-1',
        productId: 'prod-2',
        quantity: 3,
        unitPrice: 65000,
        product: {
          id: 'prod-2',
          name: 'Croissant Bơ Pháp Cấp Đông',
          nameEn: 'Frozen French Butter Croissant',
          sku: 'CB-002',
          slug: 'frozen-croissant-dough-pack',
          price: 65000,
          storageType: 'FROZEN',
          images: ['/cobi/products/croissant.png'],
        },
      },
    ];

    const addedCount = useCartStore.getState().reorderItems(orderItems);
    const state = useCartStore.getState();

    assert.equal(addedCount, 5);
    assert.equal(state.isOpen, true);
    assert.equal(state.items.length, 2);
    assert.equal(state.getTotalItems(), 5);
    assert.equal(state.getTotalPrice(), 2 * 45000 + 3 * 65000);
    assert.equal(state.hasMixedStorage(), true);
  });
});
