import type { Role } from './auth';

export type { Role };

export interface UserAddress {
  id: string;
  label?: string;
  recipientName: string;
  phone: string;
  address: string;
  isDefault?: boolean;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: Role;
  isActive?: boolean;
  mustChangePassword?: boolean;
  tempPasswordExpiresAt?: string | null;
  branchId?: string | null;
  addresses?: UserAddress[] | null;
  branch?: {
    id: string;
    name: string;
    nameEn?: string | null;
    city?: string;
    address?: string;
    addressEn?: string | null;
    openHours?: string;
    phone?: string;
  } | null;
  _count?: {
    orders?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  phone?: string;
  addresses?: UserAddress[];
}

export interface CreateUserInput {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role?: Role;
  branchId?: string | null;
  isActive?: boolean;
}

export interface UpdateUserInput {
  fullName?: string;
  phone?: string;
  role?: Role;
  branchId?: string | null;
  isActive?: boolean;
  password?: string;
  addresses?: UserAddress[];
}

export type UserPayload = CreateUserInput;
