import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from './order';

export interface SupportedBank {
  bankCode: string;
  bankBin: string;
  bankName: string;
  shortName?: string;
}

export interface BranchQrAvailability {
  branchId: string;
  branchName?: string;
  region?: string | null;
  vietQrEnabled: boolean;
  bankCode?: string | null;
  bankName?: string | null;
  paymentNote?: string | null;
}

export interface BranchPaymentConfigDetail {
  id?: string;
  branchId?: string;
  bankCode: string;
  bankBin: string;
  bankName?: string | null;
  accountNumber: string;
  maskedAccountNumber?: string;
  accountName: string;
  isEnabled: boolean;
  paymentNote?: string | null;
  updatedAt?: string;
  updatedById?: string | null;
  updatedBy?: {
    id: string;
    fullName?: string;
    email?: string;
  } | null;
}

export interface AdminBranchPaymentConfigRow {
  branchId: string;
  branchName: string;
  region?: string | null;
  branchIsActive?: boolean;
  hasConfig: boolean;
  vietQrEnabled: boolean;
  config: BranchPaymentConfigDetail | null;
}

export interface UpsertBranchPaymentConfigInput {
  bankCode: string;
  bankBin?: string;
  bankName?: string;
  accountNumber: string;
  accountName: string;
  isEnabled?: boolean;
  paymentNote?: string | null;
}

export type UpdateBranchPaymentConfigInput = Partial<UpsertBranchPaymentConfigInput>;

export interface ConfirmManualPaymentInput {
  paymentReference?: string;
  note?: string;
}

export interface VietQrRawPayload {
  qrPayload?: string | null;
  qrContent?: string | null;
  qrString?: string | null;
  emvQr?: string | null;
  emvPayload?: string | null;
  payload?: string | null;
  qrCode?: string | null;
  qrDataUrl?: string | null;
  qrImageUrl?: string | null;
  qrSvg?: string | null;
  bankCode?: string | null;
  bankBin?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  accountHolder?: string | null;
  amount?: number | null;
  transferContent?: string | null;
  content?: string | null;
  memo?: string | null;
  addInfo?: string | null;
  description?: string | null;
  paymentNote?: string | null;
  note?: string | null;
  expiresAt?: string | null;
}

export interface VietQrDisplayInfo {
  emvPayload: string | null;
  qrDataUrl: string | null;
  qrSvg: string | null;
  bankCode: string | null;
  bankBin: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  amount: number;
  transferContent: string;
  paymentNote: string | null;
  expiresAt: string | null;
}

export interface TrackedOrderPaymentInfo {
  orderId: string;
  orderCode: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  discountAmount?: number;
  shippingFee?: number;
  totalAmount: number;
  paidAt?: string | null;
  paymentExpiresAt?: string | null;
  isExpired?: boolean;
  paymentReference?: string | null;
  confirmedById?: string | null;
  vietQr?: VietQrRawPayload | null;
  updatedAt?: string;
}

export type PendingTransferOrder = Order & {
  orderId?: string;
  branchName?: string | null;
  customerName?: string | null;
  paymentExpiresAt?: string | null;
  isExpired?: boolean;
};

export interface PayosStatusResponse {
  configured: boolean;
  reason?: string;
}

export interface PayosPaymentLinkResponse {
  orderId: string;
  orderCode: number;
  amount: number;
  checkoutUrl: string | null;
  qrCode: string | null;
  accountNumber: string | null;
  accountName: string | null;
  description: string;
  expiresAt: string | null;
}

export type PayosUnmatchedStatus = 'UNMATCHED' | 'ASSIGNED' | 'IGNORED';

export interface PayosUnmatchedPayment {
  id: string;
  reference: string;
  paymentLinkId?: string | null;
  orderCode?: number | null;
  amount: number;
  currency?: string | null;
  description?: string | null;
  accountNumber?: string | null;
  transactionDateTime?: string | null;
  reason: string;
  status: PayosUnmatchedStatus;
  assignedOrderId?: string | null;
  assignedOrder?: {
    id: string;
    orderCode: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    totalAmount: number;
  } | null;
  resolvedById?: string | null;
  resolvedBy?: {
    id: string;
    fullName?: string;
    email?: string;
  } | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface PayosUnmatchedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  statusCounts: {
    ALL: number;
    UNMATCHED: number;
    ASSIGNED: number;
    IGNORED: number;
  };
}

export interface PayosUnmatchedListResponse {
  data: PayosUnmatchedPayment[];
  meta: PayosUnmatchedMeta;
}

export interface PayosAssignUnmatchedResponse {
  unmatched: PayosUnmatchedPayment;
  order: {
    orderId: string;
    orderCode: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    paymentReference?: string | null;
    transitioned: boolean;
    alreadyPaid: boolean;
  };
}

export interface PaymentStatusEventPayload {
  orderId: string;
  status: 'PAID' | 'UNPAID' | 'EXPIRED' | 'CANCELLED';
  paymentMethod: PaymentMethod;
}
