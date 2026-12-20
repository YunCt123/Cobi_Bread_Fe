export type AiChatRole = 'user' | 'assistant';

export interface AiChatHistoryItem {
  role: AiChatRole;
  content: string;
}

export interface AiChatRequest {
  message: string;
  branchId?: string;
  sessionId?: string;
  lang?: 'vi' | 'en';
  history?: AiChatHistoryItem[];
}

export interface AiSuggestedProduct {
  id: string;
  slug: string;
  sku?: string;
  name: string;
  nameEn?: string | null;
  price: number;
  image?: string | null;
  categoryName?: string | null;
  storageType?: 'FRESH' | 'FROZEN' | 'AMBIENT';
  availableQty: number;
  inStock: boolean;
  branchId?: string | null;
  availableBranches: Array<{ branchId: string; branchName: string; availableQty: number }>;
  productPath: string;
}

export type AiChatStatus = 'ok' | 'degraded' | 'rate_limited' | 'unavailable';

export interface AiChatResult {
  reply: string;
  status: AiChatStatus;
  products: AiSuggestedProduct[];
}

export interface AiChatMessage {
  id: string;
  role: AiChatRole;
  content: string;
  status?: AiChatStatus;
  products?: AiSuggestedProduct[];
}
