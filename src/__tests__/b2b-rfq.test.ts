import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { b2bRfqService } from '@/services/b2bRfqService';
import type { B2bRfq, B2bRfqStatus, BusinessType } from '@/types/b2b';

describe('B2B RFQ Service Tests', () => {
  it('b2bRfqService.create sends normalized BusinessType enum and productInterests: string[]', async () => {
    const origPost = api.post;
    let postedUrl = '';
    let postedBody: Record<string, unknown> = {};

    api.post = (async (url: string, data?: unknown) => {
      postedUrl = url;
      postedBody = (data || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'rfq-1',
          rfqCode: 'RFQ-2026-0001',
          status: 'NEW',
          adminNote: null,
          createdAt: '2026-11-30T09:35:00.000Z',
          ...(data as Record<string, unknown>),
        },
      };
    }) as typeof api.post;

    try {
      const businessTypes: BusinessType[] = [
        'CAFE',
        'HOTEL',
        'RESTAURANT',
        'DISTRIBUTOR',
        'OTHER',
      ];

      for (const businessType of businessTypes) {
        const created = await b2bRfqService.create({
          companyName: 'Highlands Coffee Partner',
          contactName: 'Trần Minh Anh',
          email: 'procurement@partner.vn',
          phone: '0909888111',
          businessType,
          expectedVolume: '1.000 - 3.000 bánh / tháng',
          productInterests: ['Bánh Mì Đông Lạnh B2B', 'Croissant & Pastry'],
          notes: 'Cần giao hàng lạnh khu vực Quận 1 và Quận 7.',
        });

        assert.equal(postedUrl, API_ENDPOINTS.B2B_RFQ.BASE);
        assert.equal(postedBody.businessType, businessType);
        assert.equal(Array.isArray(postedBody.productInterests), true);
        assert.deepEqual(postedBody.productInterests, [
          'Bánh Mì Đông Lạnh B2B',
          'Croissant & Pastry',
        ]);
        assert.equal('interestedProducts' in postedBody, false);
        assert.equal(created.rfqCode, 'RFQ-2026-0001');
        assert.equal(created.status, 'NEW');
      }
    } finally {
      api.post = origPost;
    }
  });

  it('b2bRfqService.getMyRfqs fetches authenticated user RFQs from /b2b-rfq/my', async () => {
    const origGet = api.get;
    const sample: B2bRfq[] = [
      {
        id: 'rfq-my-1',
        rfqCode: 'RFQ-2026-0088',
        companyName: 'The Coffee House Demo',
        contactName: 'Nguyễn An',
        email: 'an@tch.vn',
        phone: '0909123456',
        businessType: 'CAFE',
        expectedVolume: '2.000 - 5.000 bánh / tháng',
        productInterests: ['Bánh Mì Đông Lạnh B2B'],
        adminNote: 'Đã gửi bảng giá sỉ mức chiết khấu 18%.',
        status: 'QUOTED',
        createdAt: '2026-11-30T10:00:00.000Z',
      },
    ];

    let requestedUrl = '';
    let wrappedMode = false;

    api.get = (async (url: string) => {
      requestedUrl = url;
      return {
        data: wrappedMode ? { data: sample } : sample,
      };
    }) as typeof api.get;

    try {
      const list = await b2bRfqService.getMyRfqs();
      assert.equal(requestedUrl, API_ENDPOINTS.B2B_RFQ.MY);
      assert.equal(list.length, 1);
      assert.equal(list[0].adminNote, 'Đã gửi bảng giá sỉ mức chiết khấu 18%.');

      wrappedMode = true;
      const wrappedList = await b2bRfqService.getMyRfqs();
      assert.equal(wrappedList.length, 1);
      assert.equal(wrappedList[0].rfqCode, 'RFQ-2026-0088');
    } finally {
      api.get = origGet;
    }
  });

  it('b2bRfqService.trackRfq queries /b2b-rfq/track with code and email', async () => {
    const origGet = api.get;
    let capturedUrl = '';
    let capturedConfig: { params?: Record<string, unknown> } | undefined;

    api.get = (async (url: string, config?: { params?: Record<string, unknown> }) => {
      capturedUrl = url;
      capturedConfig = config;
      return {
        data: {
          data: {
            id: 'rfq-track-1',
            rfqCode: 'RFQ-2026-0099',
            companyName: 'Park Hyatt Saigon',
            contactName: 'Chef Minh',
            email: 'chef@hyatt.vn',
            phone: '02838241234',
            businessType: 'HOTEL',
            productInterests: ['Bánh Mì Đông Lạnh B2B'],
            adminNote: 'Mẫu thử đã xuất kho lạnh Quận 1.',
            status: 'CONTACTED',
            createdAt: '2026-11-30T10:15:00.000Z',
          },
        },
      };
    }) as typeof api.get;

    try {
      const tracked = await b2bRfqService.trackRfq('RFQ-2026-0099', 'chef@hyatt.vn');
      assert.equal(capturedUrl, API_ENDPOINTS.B2B_RFQ.TRACK);
      assert.deepEqual(capturedConfig?.params, {
        code: 'RFQ-2026-0099',
        email: 'chef@hyatt.vn',
      });
      assert.equal(tracked.id, 'rfq-track-1');
      assert.equal(tracked.status, 'CONTACTED');
      assert.equal(tracked.adminNote, 'Mẫu thử đã xuất kho lạnh Quận 1.');
    } finally {
      api.get = origGet;
    }
  });

  it('b2bRfqService.cancelRfq patches /b2b-rfq/:id/cancel and returns CANCELLED status', async () => {
    const origPatch = api.patch;
    let patchedUrl = '';

    api.patch = (async (url: string) => {
      patchedUrl = url;
      return {
        data: {
          id: 'rfq-cancel-1',
          rfqCode: 'RFQ-2026-0010',
          companyName: 'Demo Bistro',
          contactName: 'Lê Bình',
          email: 'binh@bistro.vn',
          phone: '0908777666',
          businessType: 'RESTAURANT',
          productInterests: ['Bánh Mì Đông Lạnh B2B'],
          status: 'CANCELLED',
          createdAt: '2026-11-30T09:00:00.000Z',
        },
      };
    }) as typeof api.patch;

    try {
      const cancelled = await b2bRfqService.cancelRfq('rfq-cancel-1');
      assert.equal(patchedUrl, '/b2b-rfq/rfq-cancel-1/cancel');
      assert.equal(cancelled.status, 'CANCELLED');
    } finally {
      api.patch = origPatch;
    }
  });

  it('b2bRfqService.getAll handles both array and { data: B2bRfq[] } responses', async () => {
    const origGet = api.get;
    const sample: B2bRfq[] = [
      {
        id: 'rfq-1',
        rfqCode: 'RFQ-2026-0001',
        companyName: 'Saigon Lotte Hotel',
        contactName: 'Lê Hoàng',
        email: 'chef@lottehotel.vn',
        phone: '02838233333',
        businessType: 'HOTEL',
        expectedVolume: '500 bánh / ngày',
        productInterests: ['Shokupan Classic'],
        status: 'NEW',
        createdAt: '2026-11-30T08:00:00.000Z',
      },
    ];

    let returnWrapped = false;
    let lastUrl = '';

    api.get = (async (url: string) => {
      lastUrl = url;
      return {
        data: returnWrapped ? { data: sample, meta: { total: 1 } } : sample,
      };
    }) as typeof api.get;

    try {
      const direct = await b2bRfqService.getAll();
      assert.equal(lastUrl, API_ENDPOINTS.B2B_RFQ.BASE);
      assert.equal(direct.length, 1);

      returnWrapped = true;
      const wrapped = await b2bRfqService.getAll({ status: 'NEW' });
      assert.equal(wrapped.length, 1);
      assert.equal(wrapped[0].companyName, 'Saigon Lotte Hotel');
    } finally {
      api.get = origGet;
    }
  });

  it('b2bRfqService.updateStatus patches /b2b-rfq/:id/status with { status, adminNote }', async () => {
    const origPatch = api.patch;
    let patchedUrl = '';
    let patchedBody: Record<string, unknown> = {};

    api.patch = (async (url: string, data?: unknown) => {
      patchedUrl = url;
      patchedBody = (data || {}) as Record<string, unknown>;
      return {
        data: {
          id: 'rfq-1',
          rfqCode: 'RFQ-2026-0001',
          companyName: 'Saigon Lotte Hotel',
          contactName: 'Lê Hoàng',
          email: 'chef@lottehotel.vn',
          phone: '02838233333',
          businessType: 'HOTEL',
          productInterests: ['Shokupan Classic'],
          status: patchedBody.status as B2bRfqStatus,
          adminNote: patchedBody.adminNote as string | undefined,
          createdAt: '2026-11-30T08:00:00.000Z',
        },
      };
    }) as typeof api.patch;

    try {
      const nextStates: B2bRfqStatus[] = [
        'CONTACTED',
        'QUOTED',
        'WON',
        'LOST',
        'CANCELLED',
      ];
      for (const status of nextStates) {
        const res = await b2bRfqService.updateStatus('rfq-1', {
          status,
          adminNote: `Ghi chú trạng thái ${status}`,
        });
        assert.equal(patchedUrl, '/b2b-rfq/rfq-1/status');
        assert.deepEqual(patchedBody, {
          status,
          adminNote: `Ghi chú trạng thái ${status}`,
        });
        assert.equal(res.status, status);
        assert.equal(res.adminNote, `Ghi chú trạng thái ${status}`);
      }
    } finally {
      api.patch = origPatch;
    }
  });
});
