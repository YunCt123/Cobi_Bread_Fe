import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { analyticsService } from '@/services/analyticsService';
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
import type { User, UserAddress } from '@/types/user';

describe('Customer UX Services, AddressBook & Reorder Unit Tests', () => {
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

  it('AddressBook helpers manage default address, upsert, and removal deterministically', () => {
    const initial = normalizeAddresses([]);
    assert.equal(initial.length, 0);
    assert.equal(getDefaultAddress(initial), null);

    // First address inserted automatically becomes default
    const afterFirst = upsertAddress(initial, {
      label: 'Nhà riêng',
      recipientName: 'Khách Hàng A',
      phone: '0909111222',
      address: 'Số 2 Đường số 8, Tân Phú, Quận 7',
      isDefault: false,
    });
    assert.equal(afterFirst.length, 1);
    assert.equal(afterFirst[0].isDefault, true);
    assert.equal(getDefaultAddress(afterFirst)?.recipientName, 'Khách Hàng A');

    // Second address with isDefault=true becomes the new default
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
    assert.equal(getDefaultAddress(afterSecond)?.label, 'Văn phòng');

    // Switch default back to first address
    const switched = setDefaultAddress(afterSecond, afterSecond[0].id);
    assert.equal(getDefaultAddress(switched)?.id, afterSecond[0].id);

    // Removing the default address promotes the remaining address to default
    const afterRemove = removeAddress(switched, afterSecond[0].id);
    assert.equal(afterRemove.length, 1);
    assert.equal(afterRemove[0].isDefault, true);
    assert.equal(getDefaultAddress(afterRemove)?.label, 'Văn phòng');
  });

  it('useCartStore.reorderItems adds all order items into cart and opens Cart Drawer', () => {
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
