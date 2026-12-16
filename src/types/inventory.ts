import type { StorageType } from './product';

export type BatchStatus = 'IN_TRANSIT' | 'AVAILABLE' | 'EXPIRED' | 'DISPOSED';

export interface InventoryBatch {
  id: string;
  branchId: string;
  productId: string;
  batchCode: string;
  quantity: number;
  manufacturedAt: string;
  expiresAt: string;
  expiredAt?: string;
  status?: BatchStatus;
  receivedAt?: string | null;
  disposedAt?: string | null;
  disposedById?: string | null;
  disposalReason?: string | null;
  disposedBy?: {
    id: string;
    fullName: string;
  } | null;
  createdAt?: string;
  updatedAt?: string;
  product?: {
    id: string;
    name: string;
    nameEn?: string | null;
    sku: string;
    storageType: StorageType;
    price: number;
  };
  branch?: {
    id: string;
    name: string;
    nameEn?: string | null;
    city?: string;
    region?: string | null;
  };
}

export interface CreateInventoryBatchInput {
  branchId?: string;
  productId: string;
  batchCode: string;
  quantity: number;
  manufacturedAt: string;
  expiresAt: string;
  status?: BatchStatus;
}

export type CreateBatchPayload = CreateInventoryBatchInput;

export interface ProductAvailability {
  branchId: string;
  branchName: string;
  productId: string;
  productName: string;
  sku: string;
  totalAvailable: number;
  availableQty?: number;
  isOutOfStock?: boolean;
  inTransitQty?: number;
  batchesCount: number;
  earliestExpiry: string | null;
  activeBatches: Array<{
    id: string;
    batchCode: string;
    quantity: number;
    expiresAt: string;
    status?: BatchStatus;
  }>;
}

export interface BranchAvailabilitySnapshot {
  branchId: string;
  branchName?: string;
  region?: string | null;
  items: ProductAvailability[];
  availabilityMap: Record<string, number>;
}

export interface ProductBranchAvailabilityItem {
  branchId: string;
  branchName: string;
  branchNameEn?: string | null;
  address?: string | null;
  addressEn?: string | null;
  city?: string | null;
  cityEn?: string | null;
  region?: string | null;
  regionEn?: string | null;
  phone?: string | null;
  openHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distanceKm?: number | null;
  availableQty: number;
  inTransitQty?: number;
  isAvailable: boolean;
  earliestExpiry?: string | null;
}

export interface DisposeBatchInput {
  reason: string;
}

export interface LowStockProductAlert {
  branchId: string;
  branchName?: string;
  productId: string;
  productName?: string;
  sku?: string;
  availableQty: number;
}

export interface InventoryAlertsResponse {
  generatedAt: string;
  expiringBatches: InventoryBatch[];
  expiredBatches: InventoryBatch[];
  lowStockProducts: LowStockProductAlert[];
}

export type BranchInventoryAvailability = ProductAvailability[];
