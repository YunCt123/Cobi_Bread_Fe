import type { StorageType } from './product';

export type BusinessType = 'CAFE' | 'HOTEL' | 'RESTAURANT' | 'DISTRIBUTOR' | 'OTHER';

export type B2bBusinessType = BusinessType;

export type B2bRfqStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'QUOTED'
  | 'WON'
  | 'COMPLETED'
  | 'LOST'
  | 'CANCELLED';

export interface B2bRfqItemInput {
  productId: string;
  quantity?: number | null;
}

export interface B2bRfqItem {
  id: string;
  rfqId: string;
  productId: string;
  quantity?: number | null;
  createdAt?: string;
  product?: {
    id: string;
    name: string;
    nameEn?: string | null;
    sku: string;
    price: number;
    storageType?: StorageType;
    images?: string[] | string;
  };
}

export interface B2bRfq {
  id: string;
  rfqCode?: string | null;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  businessType: BusinessType | string;
  expectedVolume?: string | null;
  productInterests: string[];
  items?: B2bRfqItem[];
  notes?: string | null;
  adminNote?: string | null;
  status: B2bRfqStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateB2bRfqInput {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  businessType: BusinessType;
  expectedVolume?: string;
  productInterests: string[];
  items?: B2bRfqItemInput[];
  notes?: string;
}

export interface QueryB2bRfqParams {
  status?: B2bRfqStatus | string;
  businessType?: BusinessType | string;
  search?: string;
}

export interface TrackB2bRfqParams {
  code: string;
  email: string;
}

export interface UpdateB2bRfqStatusInput {
  status: B2bRfqStatus;
  adminNote?: string;
}

export interface ApproveB2bRfqInput {
  adminNote?: string;
}

export interface ApproveB2bRfqResponse {
  rfq?: B2bRfq;
  data?: B2bRfq;
  user?: {
    id: string;
    email: string;
    fullName?: string;
    role: string;
    mustChangePassword?: boolean;
    tempPasswordExpiresAt?: string | null;
  };
  account?: {
    id?: string;
    email?: string;
    role?: string;
    isNewAccount?: boolean;
    tempPassword?: string;
    tempPasswordExpiresAt?: string | null;
  };
  tempPassword?: string;
  tempPasswordExpiresAt?: string | null;
  isNewAccount?: boolean;
  message?: string;
}
