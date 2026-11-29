import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import {
  uploadService,
  validateMediaFile,
  isVideoMediaUrl,
  MAX_MEDIA_FILE_BYTES,
} from '@/services/uploadService';
import { parseQrProductInput } from '@/utils/qrProductParser';

describe('QR Product Parser & Upload Service Tests', () => {
  it('parseQrProductInput parses Format 1 (Full JSON label)', () => {
    const jsonPayload = JSON.stringify({
      sku: 'cb-kt-01',
      name: 'Bánh Mì Kem Tươi Phô Mai',
      nameEn: 'Cheese Fresh Cream Bread',
      price: 35000,
      quantity: 100,
      netWeightG: 75,
      storageType: 'FRESH',
      shelfLifeChilledDays: 3,
      shelfLifeFrozenDays: 30,
      categorySlug: 'banh-mi-kem-tuoi',
      ingredients: 'Bột mì, phô mai, kem tươi',
      ingredientsEn: 'Wheat flour, cheese, fresh cream',
      description: 'Bánh mềm thơm béo ngậy',
      descriptionEn: 'Soft creamy cheese bread',
    });

    const result = parseQrProductInput(jsonPayload);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.format, 'JSON');
      assert.equal(result.data.sku, 'CB-KT-01');
      assert.equal(result.data.name, 'Bánh Mì Kem Tươi Phô Mai');
      assert.equal(result.data.nameEn, 'Cheese Fresh Cream Bread');
      assert.equal(result.data.price, 35000);
      assert.equal(result.data.quantity, 100);
      assert.equal(result.data.netWeightG, 75);
      assert.equal(result.data.storageType, 'FRESH');
      assert.equal(result.data.shelfLifeChilledDays, 3);
      assert.equal(result.data.shelfLifeFrozenDays, 30);
      assert.equal(result.data.categorySlug, 'banh-mi-kem-tuoi');
      assert.equal(result.data.ingredients, 'Bột mì, phô mai, kem tươi');
    }
  });

  it('parseQrProductInput parses Format 2 (Pipe-delimited compact format)', () => {
    const pipePayload = 'CB-CR-09|Croissant Bơ Pháp|42000|85|FROZEN|2|180';
    const result = parseQrProductInput(pipePayload);

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.format, 'PIPE');
      assert.equal(result.data.sku, 'CB-CR-09');
      assert.equal(result.data.name, 'Croissant Bơ Pháp');
      assert.equal(result.data.price, 42000);
      assert.equal(result.data.netWeightG, 85);
      assert.equal(result.data.storageType, 'FROZEN');
      assert.equal(result.data.shelfLifeChilledDays, 2);
      assert.equal(result.data.shelfLifeFrozenDays, 180);
    }
  });

  it('parseQrProductInput parses Format 3 (Plain Barcode / SKU)', () => {
    const result = parseQrProductInput('  8938501234567  ');
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.format, 'BARCODE');
      assert.equal(result.data.sku, '8938501234567');
    }
  });

  it('parseQrProductInput rejects empty, malformed JSON, and invalid pipe strings', () => {
    const emptyRes = parseQrProductInput('   ');
    assert.equal(emptyRes.ok, false);

    const badJsonRes = parseQrProductInput('{"sku": "CB-1", bad json}');
    assert.equal(badJsonRes.ok, false);

    const badPipeRes = parseQrProductInput('CB-1||not-a-price|75|FRESH|3|30');
    assert.equal(badPipeRes.ok, false);

    const badStorageRes = parseQrProductInput('CB-1|Bánh Mì|30000|75|UNKNOWN|3|30');
    assert.equal(badStorageRes.ok, false);
  });

  it('uploadService.uploadMedia sends FormData file field and returns full Cloudinary metadata', async () => {
    const origPost = api.post;
    let postedUrl = '';
    let sentFormData: unknown = null;

    api.post = (async (url: string, data?: unknown) => {
      postedUrl = url;
      sentFormData = data;
      return {
        data: {
          url: 'https://res.cloudinary.com/cobi/image/upload/v1/croissant.webp',
          publicId: 'cobi/croissant',
          resourceType: 'image',
          format: 'webp',
          bytes: 124560,
        },
      };
    }) as typeof api.post;

    try {
      const file = new File(['abc'], 'croissant.webp', { type: 'image/webp' });
      const res = await uploadService.uploadMedia(file);

      assert.equal(postedUrl, API_ENDPOINTS.UPLOADS.MEDIA);
      assert.ok(sentFormData instanceof FormData);
      assert.equal(res.url, 'https://res.cloudinary.com/cobi/image/upload/v1/croissant.webp');
      assert.equal(res.publicId, 'cobi/croissant');
      assert.equal(res.resourceType, 'image');
      assert.equal(res.format, 'webp');
      assert.equal(res.bytes, 124560);
    } finally {
      api.post = origPost;
    }
  });

  it('validateMediaFile and isVideoMediaUrl enforce allowed formats and 50MB limit', () => {
    assert.deepEqual(
      validateMediaFile({ name: 'bread.png', type: 'image/png', size: 1024 }),
      { ok: true, kind: 'image' }
    );
    assert.deepEqual(
      validateMediaFile({ name: 'promo.mp4', type: 'video/mp4', size: 5_000_000 }),
      { ok: true, kind: 'video' }
    );
    assert.deepEqual(
      validateMediaFile({ name: 'script.exe', type: 'application/x-msdownload', size: 512 }),
      { ok: false, code: 'INVALID_TYPE' }
    );
    assert.deepEqual(
      validateMediaFile({ name: 'huge.mp4', type: 'video/mp4', size: MAX_MEDIA_FILE_BYTES + 1 }),
      { ok: false, code: 'FILE_TOO_LARGE' }
    );
    assert.equal(isVideoMediaUrl('https://res.cloudinary.com/cobi/video/upload/v1/bake.mp4'), true);
    assert.equal(isVideoMediaUrl('/cobi/introduce/DSC9528-5-1.png'), false);
  });
});
