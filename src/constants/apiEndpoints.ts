export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    CHANGE_PASSWORD: '/auth/change-password',
    ME: '/auth/me',
  },
  BRANCHES: {
    BASE: '/branches',
    REGIONS: '/branches/regions',
    BY_ID: (id: string) => `/branches/${id}`,
    STATUS: (id: string) => `/branches/${id}/status`,
  },
  CATEGORIES: {
    BASE: '/categories',
    BY_ID: (id: string) => `/categories/${id}`,
  },
  PRODUCTS: {
    BASE: '/products',
    BY_SLUG: (slug: string) => `/products/${slug}`,
    BY_ID: (id: string) => `/products/${id}`,
    BRANCH_AVAILABILITY: (id: string) => `/products/${id}/branch-availability`,
  },
  INVENTORY: {
    AVAILABILITY: '/inventory/availability',
    BATCHES: '/inventory/batches',
    RECEIVE_BATCH: (id: string) => `/inventory/batches/${id}/receive`,
    DISPOSE_BATCH: (id: string) => `/inventory/batches/${id}/dispose`,
    ALERTS: '/inventory/alerts',
  },
  ORDERS: {
    BASE: '/orders',
    BY_ID: (id: string) => `/orders/${id}`,
    MY_ORDERS: '/orders/my-orders',
    STATUS: (id: string) => `/orders/${id}/status`,
    ASSIGN_BRANCH: (id: string) => `/orders/${id}/assign-branch`,
    PACKING_SLIP: (id: string) => `/orders/${id}/packing-slip`,
    PAY_VNPAY: (id: string) => `/orders/${id}/pay/vnpay`,
    PAYMENT_INFO: (id: string) => `/orders/${id}/payment-info`,
  },
  PAYMENTS: {
    VNPAY_VERIFY_RETURN: '/payments/vnpay/verify-return',
  },
  USERS: {
    BASE: '/users',
    ME_PROFILE: '/users/me/profile',
    BY_ID: (id: string) => `/users/${id}`,
    STATUS: (id: string) => `/users/${id}/status`,
    BRANCH: (id: string) => `/users/${id}/branch`,
  },
  UPLOADS: {
    MEDIA: '/uploads/media',
  },
  B2B_RFQ: {
    BASE: '/b2b-rfq',
    MY: '/b2b-rfq/my',
    TRACK: '/b2b-rfq/track',
    BY_ID: (id: string) => `/b2b-rfq/${id}`,
    STATUS: (id: string) => `/b2b-rfq/${id}/status`,
    CANCEL: (id: string) => `/b2b-rfq/${id}/cancel`,
    APPROVE: (id: string) => `/b2b-rfq/${id}/approve`,
  },
  STAFF: {
    POS_ORDERS: '/staff/pos-orders',
    SALES_REPORT: '/staff/reports/sales',
    STOCK_REPORTS: '/staff/stock-reports',
    MARK_STOCK_REPORT_READ: (id: string) => `/staff/stock-reports/${id}/read`,
  },
  ANALYTICS: {
    ADMIN_OVERVIEW: '/analytics/admin-overview',
    BRANCH_OVERVIEW: '/analytics/branch-overview',
    TRACK_VISIT: '/analytics/track-visit',
  },
} as const;
