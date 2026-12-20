import type { StorageType } from './product';
import type { VietQrRawPayload } from './payment';

export type OrderSource = 'RETAIL' | 'POS' | 'B2B';

export type OrderStatus =
  | 'PENDING'
  | 'PAID'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'CANCELLED';

export type ActivePaymentMethod = 'COD' | 'BANK_TRANSFER' | 'VIETQR';

export type PaymentMethod = ActivePaymentMethod | 'CASH' | 'VNPAY' | 'MOMO';

export type PaymentStatus = 'UNPAID' | 'PAID' | 'FAILED' | 'REFUNDED';

export type DeliveryType = 'EXPRESS_NOW' | 'SCHEDULED' | 'PICKUP';

export interface ShippingAddress {
  type?: string;
  recipientName: string;
  phone: string;
  address: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  batchId?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
  currentBranchRemainingQty?: number | null;
  createdAt?: string;
  product?: {
    id: string;
    name: string;
    nameEn?: string | null;
    sku: string;
    slug?: string;
    price: number;
    netWeightG?: number;
    storageType?: StorageType;
    images?: string[] | string;
  };
  batch?: {
    id: string;
    batchCode: string;
    manufacturedAt?: string;
    expiresAt: string;
  } | null;
}

export interface Order {
  id: string;
  orderCode: string;
  source?: OrderSource;
  userId: string | null;
  staffId?: string | null;
  staffName?: string | null;
  branchId?: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt?: string | null;
  paymentExpiresAt?: string | null;
  isExpired?: boolean;
  paymentReference?: string | null;
  vietQr?: VietQrRawPayload | null;
  deliveryType: DeliveryType;
  subtotal?: number;
  totalItems?: number;
  shippingFee?: number;
  totalAmount: number;
  discountAmount?: number;
  shippingAddress: ShippingAddress;
  note?: string | null;
  createdAt: string;
  updatedAt?: string;
  items: OrderItem[];
  branch?: {
    id: string;
    name: string;
    nameEn?: string | null;
    city?: string;
    region?: string | null;
    address?: string;
    addressEn?: string | null;
    phone?: string;
  } | null;
  user?: {
    id: string;
    email: string;
    fullName: string;
    phone?: string | null;
  } | null;
  staff?: {
    id: string;
    fullName: string;
    email?: string;
  } | null;
}

export interface VnpayCreatePaymentResponse {
  paymentUrl: string;
  txnRef: string;
  orderId: string;
  orderCode: string;
  amount: number;
  expiresAt?: string;
}

export interface OrderPaymentInfo {
  orderId: string;
  orderCode: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  totalAmount: number;
  paidAt?: string | null;
  paymentExpiresAt?: string | null;
  isExpired?: boolean;
  paymentReference?: string | null;
  confirmedById?: string | null;
  vietQr?: VietQrRawPayload | null;
  updatedAt?: string;
}

export interface VnpayVerifyReturnResponse {
  isValidSignature?: boolean;
  valid?: boolean;
  isSuccess?: boolean;
  success?: boolean;
  orderId?: string;
  orderCode?: string;
  paymentStatus?: PaymentStatus;
  orderStatus?: OrderStatus;
  responseCode?: string;
  transactionNo?: string;
  amount?: number;
  paidAt?: string | null;
  message?: string;
}

export interface OrderPackingSlip {
  orderId?: string;
  id?: string;
  orderCode: string;
  source?: OrderSource;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  deliveryType?: DeliveryType;
  createdAt?: string;
  printedAt?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  shippingAddress?: ShippingAddress;
  note?: string | null;
  subtotal?: number;
  shippingFee?: number;
  discountAmount?: number;
  totalAmount?: number;
  totalItems?: number;
  branch?: Order['branch'];
  user?: Order['user'];
  items: OrderItem[];
}

export interface CreateOrderInput {
  branchId?: string;
  customerEmail?: string;
  items: Array<{ productId: string; quantity: number }>;
  paymentMethod: PaymentMethod;
  deliveryType: DeliveryType;
  shippingAddress: ShippingAddress;
  note?: string;
}

export type CreateOrderPayload = CreateOrderInput;
