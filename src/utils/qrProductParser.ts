import type { Category, StorageType } from '@/types/product';

export interface ParsedQrProductData {
  sku?: string;
  name?: string;
  nameEn?: string;
  price?: number;
  quantity?: number;
  netWeightG?: number;
  storageType?: StorageType;
  shelfLifeChilledDays?: number;
  shelfLifeFrozenDays?: number | null;
  categoryId?: string;
  categorySlug?: string;
  categoryName?: string;
  ingredients?: string;
  ingredientsEn?: string;
  description?: string;
  descriptionEn?: string;
  isB2b?: boolean;
}

export type QrParseResult =
  | {
      ok: true;
      format: 'JSON' | 'PIPE' | 'BARCODE';
      data: ParsedQrProductData;
    }
  | {
      ok: false;
      errorCode: 'EMPTY' | 'INVALID_JSON' | 'INVALID_PIPE' | 'INVALID_STORAGE' | 'INVALID_FORMAT';
    };

const VALID_STORAGE_TYPES: ReadonlySet<string> = new Set(['FRESH', 'FROZEN', 'AMBIENT']);

function parseOptionalNumber(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return num;
}

function parseStrictNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function parseQrProductInput(rawInput: string): QrParseResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY' };
  }

  // Format 1: Full JSON label
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, errorCode: 'INVALID_JSON' };
      }

      const rawStorage =
        typeof parsed.storageType === 'string'
          ? parsed.storageType.trim().toUpperCase()
          : undefined;
      if (rawStorage !== undefined && !VALID_STORAGE_TYPES.has(rawStorage)) {
        return { ok: false, errorCode: 'INVALID_STORAGE' };
      }

      const sku =
        typeof parsed.sku === 'string' && parsed.sku.trim()
          ? parsed.sku.trim().toUpperCase()
          : undefined;
      const name =
        typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : undefined;

      if (!sku && !name) {
        return { ok: false, errorCode: 'INVALID_JSON' };
      }

      const data: ParsedQrProductData = {
        ...(sku ? { sku } : {}),
        ...(name ? { name } : {}),
        ...(typeof parsed.nameEn === 'string' && parsed.nameEn.trim()
          ? { nameEn: parsed.nameEn.trim() }
          : {}),
        ...(parseOptionalNumber(parsed.price) !== undefined
          ? { price: parseOptionalNumber(parsed.price) }
          : {}),
        ...(parseOptionalNumber(parsed.quantity) !== undefined
          ? { quantity: parseOptionalNumber(parsed.quantity) }
          : {}),
        ...(parseOptionalNumber(parsed.netWeightG) !== undefined
          ? { netWeightG: parseOptionalNumber(parsed.netWeightG) }
          : {}),
        ...(rawStorage ? { storageType: rawStorage as StorageType } : {}),
        ...(parseOptionalNumber(parsed.shelfLifeChilledDays) !== undefined
          ? { shelfLifeChilledDays: parseOptionalNumber(parsed.shelfLifeChilledDays) }
          : {}),
        ...(parsed.shelfLifeFrozenDays === null
          ? { shelfLifeFrozenDays: null }
          : parseOptionalNumber(parsed.shelfLifeFrozenDays) !== undefined
          ? { shelfLifeFrozenDays: parseOptionalNumber(parsed.shelfLifeFrozenDays) }
          : {}),
        ...(typeof parsed.categoryId === 'string' && parsed.categoryId.trim()
          ? { categoryId: parsed.categoryId.trim() }
          : {}),
        ...(typeof parsed.categorySlug === 'string' && parsed.categorySlug.trim()
          ? { categorySlug: parsed.categorySlug.trim().toLowerCase() }
          : {}),
        ...(typeof parsed.categoryName === 'string' && parsed.categoryName.trim()
          ? { categoryName: parsed.categoryName.trim() }
          : {}),
        ...(typeof parsed.ingredients === 'string' && parsed.ingredients.trim()
          ? { ingredients: parsed.ingredients.trim() }
          : {}),
        ...(typeof parsed.ingredientsEn === 'string' && parsed.ingredientsEn.trim()
          ? { ingredientsEn: parsed.ingredientsEn.trim() }
          : {}),
        ...(typeof parsed.description === 'string' && parsed.description.trim()
          ? { description: parsed.description.trim() }
          : {}),
        ...(typeof parsed.descriptionEn === 'string' && parsed.descriptionEn.trim()
          ? { descriptionEn: parsed.descriptionEn.trim() }
          : {}),
        ...(typeof parsed.isB2b === 'boolean' ? { isB2b: parsed.isB2b } : {}),
      };

      return { ok: true, format: 'JSON', data };
    } catch {
      return { ok: false, errorCode: 'INVALID_JSON' };
    }
  }

  // Format 2: Pipe-delimited compact string:
  // SKU|Tên VI|Giá|Trọng lượng|FRESH|Hạn mát|Hạn đông
  if (trimmed.includes('|')) {
    const parts = trimmed.split('|').map((p) => p.trim());
    if (parts.length < 5) {
      return { ok: false, errorCode: 'INVALID_PIPE' };
    }

    const [rawSku, rawName, rawPrice, rawWeight, rawStorage, rawChilled, rawFrozen] = parts;
    if (!rawSku || !rawName) {
      return { ok: false, errorCode: 'INVALID_PIPE' };
    }

    const price = parseStrictNumber(rawPrice);
    const netWeightG = parseStrictNumber(rawWeight);
    const storageType = rawStorage.toUpperCase();

    if (price === null || netWeightG === null || netWeightG <= 0) {
      return { ok: false, errorCode: 'INVALID_PIPE' };
    }

    if (!VALID_STORAGE_TYPES.has(storageType)) {
      return { ok: false, errorCode: 'INVALID_STORAGE' };
    }

    const chilled = rawChilled !== undefined && rawChilled !== '' ? parseStrictNumber(rawChilled) : 3;
    const frozen =
      rawFrozen !== undefined && rawFrozen !== '' ? parseStrictNumber(rawFrozen) : null;

    if (chilled === null || (rawFrozen !== undefined && rawFrozen !== '' && frozen === null)) {
      return { ok: false, errorCode: 'INVALID_PIPE' };
    }

    return {
      ok: true,
      format: 'PIPE',
      data: {
        sku: rawSku.toUpperCase(),
        name: rawName,
        price,
        netWeightG,
        storageType: storageType as StorageType,
        shelfLifeChilledDays: chilled,
        shelfLifeFrozenDays: storageType === 'FROZEN' ? frozen ?? 30 : frozen,
      },
    };
  }

  // Format 3: Pure Barcode / SKU string
  if (/\s/.test(trimmed) || trimmed.length < 2) {
    return { ok: false, errorCode: 'INVALID_FORMAT' };
  }

  return {
    ok: true,
    format: 'BARCODE',
    data: {
      sku: trimmed.toUpperCase(),
    },
  };
}

export function resolveCategoryIdFromQr(
  parsed: ParsedQrProductData,
  categories: Category[]
): string | undefined {
  if (parsed.categoryId) {
    const byId = categories.find((c) => c.id === parsed.categoryId);
    if (byId) return byId.id;
  }
  if (parsed.categorySlug) {
    const slugLower = parsed.categorySlug.toLowerCase();
    const bySlug = categories.find((c) => c.slug.toLowerCase() === slugLower);
    if (bySlug) return bySlug.id;
  }
  if (parsed.categoryName) {
    const nameLower = parsed.categoryName.toLowerCase();
    const byName = categories.find(
      (c) =>
        c.name.toLowerCase() === nameLower ||
        (c.nameEn && c.nameEn.toLowerCase() === nameLower)
    );
    if (byName) return byName.id;
  }
  return undefined;
}
