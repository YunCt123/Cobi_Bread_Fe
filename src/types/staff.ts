import type { OrderStatus, PaymentMethod, PaymentStatus } from './order';
import type { StorageType } from './product';

export type PosPaymentMethod = 'CASH' | 'BANK_TRANSFER';

export interface CreatePosOrderInput {
  branchId?: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  paymentMethod?: PosPaymentMethod;
  discountAmount?: number;
  customerName?: string;
  customerPhone?: string;
  note?: string;
}

export interface StaffSalesReportProduct {
  productId: string;
  productName?: string;
  name?: string;
  nameEn?: string | null;
  sku?: string;
  quantitySold?: number;
  quantity?: number;
  revenue?: number;
  totalRevenue?: number;
}

export interface StaffSalesReportStaffBreakdown {
  staffId: string | null;
  staffName: string | null;
  totalOrders: number;
  totalRevenue: number;
  totalItemsSold: number;
}

export interface StaffSalesReportOrder {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  createdAt: string;
  staffId?: string | null;
  staffName?: string | null;
}

export interface StaffSalesReport {
  branchId: string | null;
  staffId?: string | null;
  range: {
    from: string;
    to: string;
  };
  summary: {
    totalOrders: number;
    totalRevenue: number;
    totalItemsSold: number;
    paymentMethodBreakdown: {
      CASH: { orders: number; revenue: number };
      BANK_TRANSFER: { orders: number; revenue: number };
    };
  };
  productsSold: StaffSalesReportProduct[];
  staffBreakdown?: StaffSalesReportStaffBreakdown[];
  orders?: StaffSalesReportOrder[];
}

export type StockReportStatus = 'NEW' | 'READ';

export interface StockReportItemInput {
  productId: string;
  remainingQty: number;
  restockQty?: number;
  note?: string;
}

export interface CreateStockReportInput {
  branchId?: string;
  items: StockReportItemInput[];
  note?: string;
}

export interface StockReportItem {
  id?: string;
  productId: string;
  remainingQty: number;
  restockQty?: number | null;
  note?: string | null;
  name?: string;
  nameEn?: string | null;
  sku?: string;
  storageType?: StorageType;
  product?: {
    id: string;
    name: string;
    nameEn?: string | null;
    sku?: string;
    storageType?: StorageType;
  } | null;
}

export interface StockReport {
  id: string;
  branchId: string;
  staffId?: string;
  staffName?: string | null;
  status: StockReportStatus;
  note?: string | null;
  readAt?: string | null;
  readById?: string | null;
  createdAt: string;
  updatedAt?: string;
  branch?: {
    id: string;
    name: string;
    nameEn?: string | null;
    city?: string;
  } | null;
  staff?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
  } | null;
  readBy?: {
    id: string;
    fullName: string;
    email?: string;
  } | null;
  items: StockReportItem[];
}

export interface StockReportsMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  statusCounts?: Record<string, number>;
}
