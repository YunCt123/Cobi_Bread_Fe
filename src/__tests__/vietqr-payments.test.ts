import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import { paymentService } from '@/services/paymentService';
import {
  canRoleConfirmManualPayment,
  maskBankAccountNumber,
  normalizeAccountHolderName,
  normalizeVietQrInfo,
  shouldStopPaymentPolling,
} from '@/utils/vietQr';

test('Mục 4: maskBankAccountNumber masks sensitive digits and normalizeAccountHolderName uppercases ASCII', () => {
  assert.equal(maskBankAccountNumber('0123456789'), '••••••6789');
  assert.equal(maskBankAccountNumber('9988'), '••88');
  assert.equal(maskBankAccountNumber('******6789'), '******6789');
  assert.equal(maskBankAccountNumber(''), '—');
  assert.equal(maskBankAccountNumber(null), '—');

  assert.equal(
    normalizeAccountHolderName('Công Ty TNHH Cobi Bread Quận 7'),
    'CONG TY TNHH COBI BREAD QUAN 7'
  );
});

test('Mục 4: normalizeVietQrInfo extracts EMVCo string + fallback fields and shouldStopPaymentPolling stops on PAID/expired/cancelled', () => {
  const normalized = normalizeVietQrInfo(
    {
      qrPayload: '00020101021238540010A0000007270124000697043601100123456789',
      bankCode: 'VCB',
      bankBin: '970436',
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      accountName: 'COBI BREAD Q7',
      amount: 175000,
      transferContent: 'CB-20261220-8899',
      paymentNote: 'Giữ nguyên mã đơn hàng',
    },
    {
      orderCode: 'CB-20261220-8899',
      totalAmount: 175000,
    }
  );

  assert.ok(normalized);
  assert.equal(
    normalized?.emvPayload,
    '00020101021238540010A0000007270124000697043601100123456789'
  );
  assert.equal(normalized?.bankCode, 'VCB');
  assert.equal(normalized?.accountNumber, '0123456789');
  assert.equal(normalized?.accountName, 'COBI BREAD Q7');
  assert.equal(normalized?.amount, 175000);
  assert.equal(normalized?.transferContent, 'CB-20261220-8899');

  assert.equal(
    shouldStopPaymentPolling({ paymentStatus: 'UNPAID', orderStatus: 'PENDING', isExpired: false }),
    false
  );
  assert.equal(
    shouldStopPaymentPolling({ paymentStatus: 'PAID', orderStatus: 'PAID', isExpired: false }),
    true
  );
  assert.equal(
    shouldStopPaymentPolling({ paymentStatus: 'UNPAID', orderStatus: 'PENDING', isExpired: true }),
    true
  );
  assert.equal(
    shouldStopPaymentPolling({ paymentStatus: 'UNPAID', orderStatus: 'CANCELLED', isExpired: false }),
    true
  );

  assert.equal(canRoleConfirmManualPayment('ADMIN'), true);
  assert.equal(canRoleConfirmManualPayment('BRANCH_MANAGER'), true);
  assert.equal(canRoleConfirmManualPayment('STAFF'), false);
  assert.equal(canRoleConfirmManualPayment('B2B'), false);
  assert.equal(canRoleConfirmManualPayment('CUSTOMER'), false);
});

test('Mục 4: paymentService calls exact BE VietQR config, availability, tracking, pending-transfers, and confirm endpoints', async () => {
  const origGet = api.get;
  const origPut = api.put;
  const origPatch = api.patch;
  const origPost = api.post;
  const origDelete = api.delete;
  const calls: Array<{ method: string; url: string; body?: unknown; params?: unknown }> = [];

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    if (url === API_ENDPOINTS.PAYMENTS.BANKS) {
      return { data: [{ bankCode: 'VCB', bankBin: '970436', bankName: 'Vietcombank' }] };
    }
    if (url === API_ENDPOINTS.PAYMENTS.BRANCH_QR_AVAILABILITY('b-1')) {
      return {
        data: {
          branchId: 'b-1',
          branchName: 'Cobi Bread Tower',
          vietQrEnabled: true,
          bankCode: 'VCB',
          bankName: 'Vietcombank',
        },
      };
    }
    if (url === API_ENDPOINTS.PAYMENTS.TRACK) {
      return {
        data: {
          orderId: 'ord-1',
          orderCode: 'CB-20261220-1111',
          paymentMethod: 'VIETQR',
          paymentStatus: 'UNPAID',
          orderStatus: 'PENDING',
          totalAmount: 125000,
          vietQr: { qrPayload: '000201...', accountNumber: '0123456789' },
        },
      };
    }
    if (url === API_ENDPOINTS.PAYMENTS.BRANCH_CONFIGS) {
      return {
        data: [
          {
            branchId: 'b-1',
            branchName: 'Cobi Bread Tower',
            hasConfig: true,
            vietQrEnabled: true,
            config: {
              bankCode: 'VCB',
              bankBin: '970436',
              bankName: 'Vietcombank',
              accountNumber: '******6789',
              accountName: 'COBI BREAD TOWER',
              isEnabled: true,
            },
          },
        ],
      };
    }
    if (url === API_ENDPOINTS.PAYMENTS.PENDING_TRANSFERS) {
      return {
        data: [
          { orderId: 'ord-1', orderCode: 'CB-20261220-1111', paymentStatus: 'UNPAID' },
          { id: 'ord-2', orderCode: 'CB-20261220-2222', paymentStatus: 'UNPAID' },
        ],
      };
    }
    return { data: { branchId: 'b-1', config: null } };
  }) as typeof api.get;

  api.put = (async (url: string, body?: unknown) => {
    calls.push({ method: 'PUT', url, body });
    return { data: { branchId: 'b-1', vietQrEnabled: true } };
  }) as typeof api.put;

  api.patch = (async (url: string, body?: unknown) => {
    calls.push({ method: 'PATCH', url, body });
    return { data: { branchId: 'b-1', vietQrEnabled: false } };
  }) as typeof api.patch;

  api.post = (async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    return { data: { orderId: 'ord-1', paymentStatus: 'PAID' } };
  }) as typeof api.post;

  api.delete = (async (url: string) => {
    calls.push({ method: 'DELETE', url });
    return { data: { deleted: true } };
  }) as typeof api.delete;

  try {
    const banks = await paymentService.getSupportedBanks();
    assert.equal(banks[0].bankCode, 'VCB');

    const avail = await paymentService.getBranchQrAvailability('b-1');
    assert.equal(avail.vietQrEnabled, true);

    const tracked = await paymentService.trackOrderPayment({
      orderCode: 'CB-20261220-1111',
      email: 'guest@cobibread.com',
      includeQr: true,
    });
    assert.equal(tracked.paymentMethod, 'VIETQR');

    const configs = await paymentService.listAdminBranchConfigs();
    assert.equal(configs.length, 1);

    await paymentService.upsertBranchConfig('b-1', {
      bankCode: 'VCB',
      bankBin: '970436',
      bankName: 'Vietcombank',
      accountNumber: '0123456789',
      accountName: 'COBI BREAD TOWER',
      isEnabled: true,
    });

    await paymentService.toggleBranchConfig('b-1', false);

    const pending = await paymentService.listPendingTransfers({ branchId: 'b-1' });
    assert.equal(pending.length, 2);
    assert.equal(pending[0].id, 'ord-1', 'must normalize BE orderId to non-empty id for React keys');
    assert.equal(pending[0].orderId, 'ord-1');
    assert.equal(pending[1].id, 'ord-2');

    await paymentService.confirmManualPayment('ord-1', {
      paymentReference: 'FT123456',
      note: 'Đã nhận tiền qua VCB',
    });

    await paymentService.deleteBranchConfig('b-1');

    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        'GET /payments/banks',
        'GET /payments/branches/b-1/qr-availability',
        'GET /payments/track',
        'GET /payments/branch-configs',
        'PUT /payments/branch-configs/b-1',
        'PATCH /payments/branch-configs/b-1',
        'GET /payments/pending-transfers',
        'POST /payments/orders/ord-1/confirm',
        'DELETE /payments/branch-configs/b-1',
      ]
    );
  } finally {
    api.get = origGet;
    api.put = origPut;
    api.patch = origPatch;
    api.post = origPost;
    api.delete = origDelete;
  }
});
