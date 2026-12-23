import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { paymentService } from '@/services/paymentService';
import {
  derivePayosPanelState,
  formatPayosCountdown,
  isPayosNotConfiguredError,
  shouldStopPayosPolling,
} from '@/utils/payosPayment';

test('derivePayosPanelState handles WAITING -> PAID via socket, polling, and EXPIRED/CANCELLED', () => {
  assert.equal(
    derivePayosPanelState({ paymentStatus: 'UNPAID', orderStatus: 'PENDING' }),
    'WAITING'
  );
  assert.equal(
    shouldStopPayosPolling({ paymentStatus: 'UNPAID', orderStatus: 'PENDING' }),
    false
  );

  // Instant transition via Socket.IO `payment:status` event
  assert.equal(
    derivePayosPanelState({
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
      socketStatus: 'PAID',
    }),
    'PAID'
  );
  assert.equal(
    shouldStopPayosPolling({
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
      socketStatus: 'PAID',
    }),
    true
  );

  // Polling fallback sees PAID from DB
  assert.equal(
    derivePayosPanelState({ paymentStatus: 'PAID', orderStatus: 'CONFIRMED' }),
    'PAID'
  );

  // Expired / cancelled stops polling
  assert.equal(
    derivePayosPanelState({
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
      isExpired: true,
    }),
    'EXPIRED_OR_CANCELLED'
  );
  assert.equal(
    derivePayosPanelState({
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
      socketStatus: 'EXPIRED',
    }),
    'EXPIRED_OR_CANCELLED'
  );
  assert.equal(
    derivePayosPanelState({ paymentStatus: 'UNPAID', orderStatus: 'CANCELLED' }),
    'EXPIRED_OR_CANCELLED'
  );
  assert.equal(
    shouldStopPayosPolling({ paymentStatus: 'UNPAID', orderStatus: 'CANCELLED' }),
    true
  );
});

test('isPayosNotConfiguredError and formatPayosCountdown behave accurately', () => {
  assert.equal(
    isPayosNotConfiguredError({
      response: { status: 503, data: { code: 'payos_not_configured' } },
    }),
    true
  );
  assert.equal(
    isPayosNotConfiguredError({
      response: { status: 500, data: { message: 'Internal error' } },
    }),
    false
  );

  const now = new Date('2026-12-24T00:00:00.000Z').getTime();
  assert.deepEqual(formatPayosCountdown('2026-12-24T00:05:30.000Z', now), {
    label: '05:30',
    expired: false,
    remainingSeconds: 330,
  });
  assert.deepEqual(formatPayosCountdown('2026-12-24T02:01:05.000Z', now), {
    label: '02:01:05',
    expired: false,
    remainingSeconds: 7265,
  });
  assert.deepEqual(formatPayosCountdown('2026-12-23T23:59:59.000Z', now), {
    label: '00:00',
    expired: true,
    remainingSeconds: 0,
  });
  assert.equal(formatPayosCountdown(null, now), null);
});

test('paymentService payOS endpoints match exact BE contracts and status fails safe to false', async () => {
  const origGet = api.get;
  const origPost = api.post;
  const calls: Array<{ method: string; url: string; body?: unknown; params?: unknown }> = [];

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    if (url === API_ENDPOINTS.PAYMENTS.PAYOS_STATUS) {
      return { data: { configured: true } };
    }
    return {
      data: {
        data: [{ id: 'u-1', reference: 'REF-1', amount: 150000, reason: 'ORDER_NOT_FOUND', status: 'UNMATCHED' }],
        meta: {
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
          statusCounts: { ALL: 1, UNMATCHED: 1, ASSIGNED: 0, IGNORED: 0 },
        },
      },
    };
  }) as typeof api.get;

  api.post = (async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    if (url === API_ENDPOINTS.PAYMENTS.PAYOS_CREATE_LINK) {
      return {
        data: {
          orderId: 'ord-1',
          orderCode: 1735000000123,
          amount: 150000,
          checkoutUrl: 'https://pay.payos.vn/web/abc',
          qrCode: '000201...',
          accountNumber: null,
          accountName: null,
          description: 'CB202612241234',
          expiresAt: '2026-12-24T02:00:00.000Z',
        },
      };
    }
    return {
      data: {
        unmatched: { id: 'u-1', status: 'ASSIGNED' },
        order: { orderId: 'ord-1', orderCode: 'CB-1', paymentStatus: 'PAID', transitioned: true, alreadyPaid: false },
      },
    };
  }) as typeof api.post;

  try {
    const status = await paymentService.getPayosStatus();
    assert.equal(status.configured, true);

    const link = await paymentService.createPayosPaymentLink('ord-1');
    assert.equal(link.accountNumber, null);
    assert.equal(link.accountName, null);
    assert.equal(link.description, 'CB202612241234');

    const unmatched = await paymentService.listPayosUnmatched({ status: 'UNMATCHED', page: 1, limit: 20 });
    assert.equal(unmatched.data.length, 1);

    const assigned = await paymentService.assignPayosUnmatched('u-1', 'ord-1');
    assert.equal(assigned.order.paymentStatus, 'PAID');

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        'GET /payments/payos/status',
        'POST /payments/payos/create-link',
        'GET /payments/payos/unmatched',
        'POST /payments/payos/unmatched/u-1/assign',
      ]
    );

    // Status error fails safe to configured: false
    api.get = (async () => {
      throw new Error('404 Not Found');
    }) as typeof api.get;
    const fallbackStatus = await paymentService.getPayosStatus();
    assert.equal(fallbackStatus.configured, false);
  } finally {
    api.get = origGet;
    api.post = origPost;
  }
});
