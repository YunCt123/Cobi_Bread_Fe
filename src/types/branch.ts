export interface Branch {
  id: string;
  code?: string;
  name: string;
  nameEn?: string | null;
  address: string;
  addressEn?: string | null;
  city: string;
  cityEn?: string | null;
  region?: string | null;
  regionEn?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
  openHours: string;
  phone: string;
  mapUrl?: string | null;
  isActive?: boolean;
  _count?: {
    orders?: number;
    batches?: number;
    users?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface BranchRegion {
  region: string;
  regionEn?: string | null;
  branchCount?: number;
  branches?: Branch[];
}

export interface QueryBranchesParams {
  lang?: string;
  region?: string;
  lat?: number;
  lng?: number;
  includeInactive?: boolean;
}

export interface CreateBranchInput {
  code?: string;
  name: string;
  nameEn?: string;
  address: string;
  addressEn?: string;
  city: string;
  cityEn?: string;
  region?: string;
  regionEn?: string;
  latitude?: number;
  longitude?: number;
  openHours: string;
  phone: string;
  mapUrl?: string;
  isActive?: boolean;
}

export type UpdateBranchInput = Partial<CreateBranchInput>;

export type BranchPayload = CreateBranchInput;
