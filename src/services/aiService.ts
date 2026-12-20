import { api } from '@/api/axios';
import { API_ENDPOINTS } from '@/constants/apiEndpoints';
import type {
  AiChatRequest,
  AiChatResult,
  AiChatStatus,
  AiSuggestedProduct,
} from '@/types/ai';

export const AI_MAX_MESSAGE_LENGTH = 500;
export const AI_MAX_HISTORY = 8;

export function buildChatPayload(req: AiChatRequest): AiChatRequest {
  const payload: AiChatRequest = {
    message: req.message.trim().slice(0, AI_MAX_MESSAGE_LENGTH),
  };
  if (req.branchId) payload.branchId = req.branchId;
  if (req.sessionId) payload.sessionId = req.sessionId.slice(0, 100);
  if (req.lang) payload.lang = req.lang;
  if (req.history && req.history.length > 0) {
    payload.history = req.history.slice(-AI_MAX_HISTORY).map((h) => ({
      role: h.role,
      content: String(h.content ?? '').slice(0, AI_MAX_MESSAGE_LENGTH),
    }));
  }
  return payload;
}

function mapProducts(raw: unknown): AiSuggestedProduct[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => {
      const branches = Array.isArray(p.availableBranches) ? p.availableBranches : [];
      const slug = String(p.slug ?? '');
      return {
        id: String(p.id ?? ''),
        slug,
        sku: typeof p.sku === 'string' ? p.sku : undefined,
        name: String(p.name ?? ''),
        nameEn: typeof p.nameEn === 'string' ? p.nameEn : null,
        price: Number(p.price) || 0,
        image: typeof p.image === 'string' ? p.image : null,
        categoryName: typeof p.categoryName === 'string' ? p.categoryName : null,
        storageType: p.storageType as AiSuggestedProduct['storageType'],
        availableQty: Math.max(0, Number(p.availableQty) || 0),
        inStock: Boolean(p.inStock),
        branchId: typeof p.branchId === 'string' ? p.branchId : null,
        availableBranches: branches.map((b: Record<string, unknown>) => ({
          branchId: String(b.branchId ?? ''),
          branchName: String(b.branchName ?? ''),
          availableQty: Math.max(0, Number(b.availableQty) || 0),
        })),
        productPath:
          typeof p.productPath === 'string' && p.productPath
            ? p.productPath
            : `/products/${slug}`,
      };
    })
    .filter((p) => p.id && p.slug);
}

function failure(status: AiChatStatus): AiChatResult {
  return { reply: '', status, products: [] };
}

export const aiService = {
  /** Never throws: network / 429 / 503 are mapped into a status the UI can render politely. */
  chat: async (req: AiChatRequest): Promise<AiChatResult> => {
    try {
      const { data } = await api.post<Record<string, unknown>>(
        API_ENDPOINTS.AI.CHAT,
        buildChatPayload(req)
      );
      const body = (data && typeof data === 'object' && 'data' in data && data.data
        ? data.data
        : data) as Record<string, unknown>;
      const status: AiChatStatus = body.status === 'degraded' ? 'degraded' : 'ok';
      return {
        reply: String(body.reply ?? ''),
        status,
        products: mapProducts(body.suggestedProducts),
      };
    } catch (err) {
      const httpStatus = (err as { response?: { status?: number } })?.response?.status;
      return failure(httpStatus === 429 ? 'rate_limited' : 'unavailable');
    }
  },
};

export const aiApi = aiService;
