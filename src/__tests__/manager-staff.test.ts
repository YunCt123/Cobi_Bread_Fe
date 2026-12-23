import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { managerStaffService } from '@/services/managerStaffService';
import {
  validateCreateManagerStaff,
  validateUpdateManagerStaff,
} from '@/utils/managerStaffValidation';

test('validateCreateManagerStaff enforces fullName, email, optional phone, and password rules matching BE', () => {
  const invalid = validateCreateManagerStaff({
    fullName: 'A',
    email: 'not-an-email',
    phone: '123',
    password: 'short',
  });
  assert.ok(invalid.fullName);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);
  assert.ok(invalid.password);

  const valid = validateCreateManagerStaff({
    fullName: 'Nguyễn Minh Quân',
    email: 'staff.q7@cobibread.com',
    phone: '+84901234567',
    password: 'StaffPass@2026',
  });
  assert.deepEqual(valid, {});

  const validNoPhone = validateCreateManagerStaff({
    fullName: 'Trần Thu Hà',
    email: 'thuha@cobibread.com',
    phone: '',
    password: 'Password123',
  });
  assert.deepEqual(validNoPhone, {});
});

test('validateUpdateManagerStaff validates fullName and optional phone', () => {
  const invalid = validateUpdateManagerStaff({ fullName: '', phone: 'abc' });
  assert.ok(invalid.fullName);
  assert.ok(invalid.phone);

  const valid = validateUpdateManagerStaff({
    fullName: 'Lê Hoàng Nam',
    phone: '0901234567',
  });
  assert.deepEqual(valid, {});
});

test('managerStaffService calls exact BE /manager/staff endpoints', async () => {
  const calls: Array<{ method: string; url: string; body?: unknown; params?: unknown }> = [];
  const origGet = api.get;
  const origPost = api.post;
  const origPatch = api.patch;

  api.get = (async (url: string, config?: { params?: unknown }) => {
    calls.push({ method: 'GET', url, params: config?.params });
    return {
      data: {
        data: [],
        meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
      },
    };
  }) as typeof api.get;

  api.post = (async (url: string, body?: unknown) => {
    calls.push({ method: 'POST', url, body });
    if (url.endsWith('/reset-password')) {
      return {
        data: {
          temporaryPassword: 'TempPassword14',
          mustChangePassword: true,
          tempPasswordExpiresAt: '2026-12-31T00:00:00.000Z',
        },
      };
    }
    return { data: { id: 'staff-1', role: 'STAFF', isActive: true } };
  }) as typeof api.post;

  api.patch = (async (url: string, body?: unknown) => {
    calls.push({ method: 'PATCH', url, body });
    return { data: { id: 'staff-1', role: 'STAFF', isActive: false } };
  }) as typeof api.patch;

  try {
    await managerStaffService.list({ search: 'quan', isActive: true, page: 2, limit: 10 });
    await managerStaffService.create({
      fullName: 'Nguyễn Minh Quân',
      email: 'STAFF@COBIBREAD.COM',
      phone: '0901234567',
      password: 'StaffPass@2026',
    });
    await managerStaffService.update('staff-1', { fullName: 'Quân Mới', phone: '' });
    await managerStaffService.updateStatus('staff-1', false);
    const reset = await managerStaffService.resetPassword('staff-1');

    assert.equal(reset.temporaryPassword, 'TempPassword14');
    assert.deepEqual(calls[0], {
      method: 'GET',
      url: '/manager/staff',
      params: { search: 'quan', isActive: true, page: 2, limit: 10 },
    });
    assert.equal(calls[1].url, '/manager/staff');
    assert.deepEqual(calls[1].body, {
      fullName: 'Nguyễn Minh Quân',
      email: 'staff@cobibread.com',
      phone: '0901234567',
      password: 'StaffPass@2026',
    });
    assert.equal(calls[2].url, '/manager/staff/staff-1');
    assert.deepEqual(calls[2].body, { fullName: 'Quân Mới', phone: null });
    assert.equal(calls[3].url, '/manager/staff/staff-1/status');
    assert.deepEqual(calls[3].body, { isActive: false });
    assert.equal(calls[4].url, '/manager/staff/staff-1/reset-password');
  } finally {
    api.get = origGet;
    api.post = origPost;
    api.patch = origPatch;
  }
});
