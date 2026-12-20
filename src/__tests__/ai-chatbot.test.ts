import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '@/api/axios';
import { aiService, buildChatPayload } from '@/services/aiService';
import { vi } from '@/i18n/vi';
import { en } from '@/i18n/en';

describe('Mục 8 — Storefront AI chatbot (POST /ai/chat)', () => {
  it('buildChatPayload trims message to 500 chars, caps history to last 8 turns and omits empty optionals', () => {
    const longMsg = '  ' + 'a'.repeat(600) + '  ';
    const history = Array.from({ length: 12 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `m${i}-` + 'x'.repeat(600),
    }));
    const payload = buildChatPayload({
      message: longMsg,
      branchId: 'branch-1',
      sessionId: 'sess-1',
      lang: 'vi',
      history,
    });
    assert.equal(payload.message.length, 500);
    assert.equal(payload.branchId, 'branch-1');
    assert.equal(payload.sessionId, 'sess-1');
    assert.equal(payload.lang, 'vi');
    assert.equal(payload.history?.length, 8);
    assert.ok(payload.history![0].content.startsWith('m4-'));
    assert.ok(payload.history!.every((h) => h.content.length <= 500));

    const bare = buildChatPayload({ message: ' hi ', lang: 'en' });
    assert.equal(bare.message, 'hi');
    assert.equal('branchId' in bare, false);
    assert.equal('history' in bare, false);
  });

  it('aiService.chat posts to /ai/chat and normalizes reply + suggestedProducts + status', async () => {
    const origPost = api.post;
    let url = '';
    let body: Record<string, unknown> | undefined;
    api.post = (async (u: string, b?: Record<string, unknown>) => {
      url = u;
      body = b;
      return {
        data: {
          reply: 'Có bánh nè',
          status: 'ok',
          suggestedProducts: [
            {
              id: 'p1',
              slug: 'banh-1',
              sku: 'CB-1',
              name: 'Bánh 1',
              nameEn: 'Bread 1',
              price: 29000,
              image: '/a.png',
              storageType: 'FRESH',
              availableQty: 7,
              inStock: true,
              availableBranches: [{ branchId: 'b1', branchName: 'Tower', availableQty: 7 }],
              productPath: '/products/banh-1',
            },
          ],
        },
      };
    }) as typeof api.post;
    try {
      const res = await aiService.chat({ message: 'Bánh nào còn?', lang: 'vi', branchId: 'b1' });
      assert.equal(url, '/ai/chat');
      assert.equal(body?.message, 'Bánh nào còn?');
      assert.equal(res.status, 'ok');
      assert.equal(res.reply, 'Có bánh nè');
      assert.equal(res.products.length, 1);
      assert.equal(res.products[0].slug, 'banh-1');
      assert.equal(res.products[0].availableQty, 7);
      assert.equal(res.products[0].inStock, true);
    } finally {
      api.post = origPost;
    }
  });

  it('aiService.chat degrades gracefully: BE degraded, 429 rate limit, 503, network error — never throws', async () => {
    const origPost = api.post;
    try {
      api.post = (async () => ({
        data: { reply: 'tạm ngưng', status: 'degraded', suggestedProducts: [] },
      })) as typeof api.post;
      const degraded = await aiService.chat({ message: 'x', lang: 'vi' });
      assert.equal(degraded.status, 'degraded');
      assert.equal(degraded.reply, 'tạm ngưng');

      api.post = (async () => {
        throw { response: { status: 429, data: { message: 'Too many' } } };
      }) as typeof api.post;
      const limited = await aiService.chat({ message: 'x', lang: 'vi' });
      assert.equal(limited.status, 'rate_limited');
      assert.deepEqual(limited.products, []);

      api.post = (async () => {
        throw { response: { status: 503 } };
      }) as typeof api.post;
      assert.equal((await aiService.chat({ message: 'x', lang: 'vi' })).status, 'unavailable');

      api.post = (async () => {
        throw new Error('Network Error');
      }) as typeof api.post;
      assert.equal((await aiService.chat({ message: 'x', lang: 'vi' })).status, 'unavailable');
    } finally {
      api.post = origPost;
    }
  });

  it('i18n VI & EN include chatbot labels', () => {
    assert.ok(vi.aiChat.title.length > 0);
    assert.ok(en.aiChat.title.length > 0);
    assert.equal(vi.aiChat.suggestions.length, en.aiChat.suggestions.length);
  });
});
