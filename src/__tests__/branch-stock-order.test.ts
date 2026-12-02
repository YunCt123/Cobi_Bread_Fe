import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { branchService } from '@/services/branchService';
import { productService } from '@/services/productService';
import { inventoryService } from '@/services/inventoryService';
import { orderService } from '@/services/orderService';
import { clampQuantityToStock, validateCartStockForBranch } from '@/utils/stock';
import { calculateDistanceKm, findNearestBranch } from '@/utils/location';
import type { Branch } from '@/types/branch';

describe('Branch Location, Stock Cap & Order Flow Tests', () => {
  it('clampQuantityToStock enforces max availableQty and flags outOfStock when 0', () => {
    const within = clampQuantityToStock(3, 10);
    assert.deepEqual(within, {
      quantity: 3,
      clamped: false,
      outOfStock: false,
      maxAllowed: 10,
    });

    const exceeded = clampQuantityToStock(12, 5);
    assert.deepEqual(exceeded, {
      quantity: 5,
      clamped: true,
      outOfStock: false,
      maxAllowed: 5,
    });

    const zeroStock = clampQuantityToStock(1, 0);
    assert.deepEqual(zeroStock, {
      quantity: 0,
      clamped: true,
      outOfStock: true,
      maxAllowed: 0,
    });

    const invalidLow = clampQuantityToStock(-2, 4);
    assert.deepEqual(invalidLow, {
      quantity: 1,
      clamped: false,
      outOfStock: false,
      maxAllowed: 4,
    });
  });

  it('validateCartStockForBranch flags OUT_OF_STOCK and EXCEEDS_STOCK items accurately', () => {
    const availabilityMap = new Map<string, number>([
      ['prod-1', 5],
      ['prod-2', 0],
    ]);

    const okResult = validateCartStockForBranch(
      [{ productId: 'prod-1', name: 'Croissant', quantity: 5 }],
      availabilityMap
    );
    assert.equal(okResult.isValid, true);
    assert.equal(okResult.issues.length, 0);

    const invalidResult = validateCartStockForBranch(
      [
        { productId: 'prod-1', name: 'Croissant', quantity: 7 },
        { productId: 'prod-2', name: 'Shokupan', quantity: 1 },
      ],
      availabilityMap
    );
    assert.equal(invalidResult.isValid, false);
    assert.equal(invalidResult.issues.length, 2);
    assert.equal(invalidResult.issues[0].reason, 'EXCEEDS_STOCK');
    assert.equal(invalidResult.issues[0].availableQty, 5);
    assert.equal(invalidResult.issues[1].reason, 'OUT_OF_STOCK');
    assert.equal(invalidResult.issues[1].availableQty, 0);
  });

  it('calculateDistanceKm and findNearestBranch pick the closest active branch', () => {
    const dSame = calculateDistanceKm(10.7769, 106.7009, 10.7769, 106.7009);
    assert.equal(dSame, 0);

    const branches: Branch[] = [
      {
        id: 'br-hn',
        name: 'Cobi Bread Hà Nội',
        address: 'Cầu Giấy, Hà Nội',
        city: 'Hà Nội',
        region: 'Hà Nội',
        latitude: 21.0285,
        longitude: 105.8542,
        openHours: '07:00 - 21:00',
        phone: '0982219841',
        isActive: true,
      },
      {
        id: 'br-q7',
        name: 'Cobi Bread Phú Mỹ Hưng',
        address: 'Quận 7, TP.HCM',
        city: 'Hồ Chí Minh',
        region: 'Hồ Chí Minh',
        latitude: 10.7295,
        longitude: 106.7198,
        openHours: '06:30 - 21:30',
        phone: '0909459387',
        isActive: true,
      },
    ];

    const nearest = findNearestBranch(branches, { lat: 10.731, lng: 106.72 });
    assert.equal(nearest?.branch.id, 'br-q7');
    assert.ok(typeof nearest?.distanceKm === 'number' && nearest.distanceKm < 2);
  });

  it('branchService.getRegions normalizes string[] and object[] responses from /branches/regions', async () => {
    const origGet = api.get;
    let lastUrl = '';
    let mode: 'strings' | 'objects' = 'strings';

    api.get = (async (url: string) => {
      lastUrl = url;
      if (mode === 'strings') {
        return { data: ['Hồ Chí Minh', 'Bình Dương'] };
      }
      return {
        data: {
          data: [
            { region: 'Hồ Chí Minh', regionEn: 'Ho Chi Minh City', branchCount: 3 },
            { region: 'Bình Dương', regionEn: 'Binh Duong', branchCount: 1 },
          ],
        },
      };
    }) as typeof api.get;

    try {
      const fromStrings = await branchService.getRegions('vi');
      assert.equal(lastUrl, API_ENDPOINTS.BRANCHES.REGIONS);
      assert.equal(fromStrings.length, 2);
      assert.equal(fromStrings[0].region, 'Hồ Chí Minh');

      mode = 'objects';
      const fromObjects = await branchService.getRegions('en');
      assert.equal(fromObjects.length, 2);
      assert.equal(fromObjects[1].region, 'Bình Dương');
      assert.equal(fromObjects[1].branchCount, 1);
    } finally {
      api.get = origGet;
    }
  });

  it('productService.getBranchAvailability fetches /products/:id/branch-availability and treats IN_TRANSIT-only as availableQty 0', async () => {
    const origGet = api.get;
    let calledUrl = '';

    api.get = (async (url: string) => {
      calledUrl = url;
      return {
        data: {
          productId: 'prod-1',
          branches: [
            {
              branchId: 'br-1',
              branchName: 'Cobi Q7',
              region: 'Hồ Chí Minh',
              availableQty: 8,
              inTransitQty: 0,
            },
            {
              branchId: 'br-2',
              branchName: 'Cobi Bình Dương',
              region: 'Bình Dương',
              availableQty: 0,
              inTransitQty: 20,
            },
          ],
        },
      };
    }) as typeof api.get;

    try {
      const result = await productService.getBranchAvailability('prod-1', {
        lat: 10.73,
        lng: 106.72,
      });
      assert.equal(calledUrl, '/products/prod-1/branch-availability');
      assert.equal(result.length, 2);
      assert.equal(result[0].availableQty, 8);
      assert.equal(result[0].isAvailable, true);
      assert.equal(result[1].availableQty, 0);
      assert.equal(result[1].inTransitQty, 20);
      assert.equal(result[1].isAvailable, false);
    } finally {
      api.get = origGet;
    }
  });

  it('inventoryService.receiveBatch calls PATCH /inventory/batches/:id/receive', async () => {
    const origPatch = api.patch;
    let patchedUrl = '';

    api.patch = (async (url: string) => {
      patchedUrl = url;
      return {
        data: {
          id: 'batch-1',
          branchId: 'br-1',
          productId: 'prod-1',
          batchCode: 'BATCH-001',
          quantity: 30,
          status: 'AVAILABLE',
          manufacturedAt: '2026-12-02T01:00:00.000Z',
          expiresAt: '2026-12-05T01:00:00.000Z',
        },
      };
    }) as typeof api.patch;

    try {
      const updated = await inventoryService.receiveBatch('batch-1');
      assert.equal(patchedUrl, '/inventory/batches/batch-1/receive');
      assert.equal(updated.status, 'AVAILABLE');
    } finally {
      api.patch = origPatch;
    }
  });

  it('orderService.create sends branchId, customerEmail, and COD / BANK_TRANSFER paymentMethod', async () => {
    const origPost = api.post;
    let postedBody: Record<string, unknown> = {};

    api.post = (async (_url: string, body?: unknown) => {
      postedBody = (body || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'ord-1',
          orderCode: 'COBI-2026-0001',
          userId: 'usr-1',
          branchId: postedBody.branchId,
          customerEmail: postedBody.customerEmail,
          status: 'PENDING',
          paymentMethod: postedBody.paymentMethod,
          paymentStatus: 'UNPAID',
          deliveryType: 'EXPRESS_NOW',
          totalAmount: 150000,
          shippingAddress: postedBody.shippingAddress,
          items: [],
          createdAt: '2026-12-02T07:00:00.000Z',
        },
      };
    }) as typeof api.post;

    try {
      const order = await orderService.create({
        branchId: 'br-q7',
        customerEmail: 'buyer@example.com',
        paymentMethod: 'BANK_TRANSFER',
        deliveryType: 'EXPRESS_NOW',
        items: [{ productId: 'prod-1', quantity: 2 }],
        shippingAddress: {
          recipientName: 'Nguyễn Minh',
          phone: '0909123456',
          address: '123 Nguyễn Văn Linh, Q7',
        },
      });

      assert.equal(postedBody.branchId, 'br-q7');
      assert.equal(postedBody.customerEmail, 'buyer@example.com');
      assert.equal(postedBody.paymentMethod, 'BANK_TRANSFER');
      assert.equal(order.orderCode, 'COBI-2026-0001');
    } finally {
      api.post = origPost;
    }
  });
});
