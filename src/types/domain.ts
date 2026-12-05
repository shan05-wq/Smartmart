export type IndustryType =
  | 'grocery'
  | 'restaurant'
  | 'cafe'
  | 'boutique'
  | 'mobile_shop'
  | 'electronics'
  | 'salon'
  | 'workshop';

export type GroceryUnit = 'kg' | 'gram' | 'litre' | 'ml' | 'packet' | 'dozen' | 'piece';

export type StaffRole = 'owner' | 'manager' | 'cashier' | 'inventory_staff';

export type AdminModuleKey =
  | 'overview'
  | 'pos'
  | 'orders'
  | 'sales'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'purchases'
  | 'suppliers'
  | 'customers'
  | 'khata'
  | 'cashbook'
  | 'expenses'
  | 'employees'
  | 'attendance'
  | 'salary'
  | 'installments'
  | 'invoices'
  | 'marketing'
  | 'qrcode'
  | 'poster'
  | 'loyalty'
  | 'reports'
  | 'settings';

export interface Business {
  id: string;
  name: string;
  slug: string;
  industryType: IndustryType;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  description?: string;
  phone?: string;
  whatsappNumber?: string;
  city: string;
  address?: string;
  mapsUrl?: string;
  mapsReviewUrl?: string;
  openingHours?: string;
  closingHours?: string;
  currency: string;
  deliveryFee?: number;
  freeDeliveryThreshold?: number;
  taxRatePercent?: number;
  loyaltySpendUnit?: number;
  loyaltyPointsPerUnit?: number;
  deliveryAreas?: string[];
  enabledModules?: AdminModuleKey[];
  announcementText?: string;
  ownerUid: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  defaultBusinessId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Membership {
  id: string;
  businessId: string;
  userUid: string;
  userEmail: string;
  displayName?: string;
  role: StaffRole;
  allowedModules?: AdminModuleKey[];
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  sortOrder?: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  businessId: string;
  sku: string;
  barcode?: string;
  name: string;
  categoryId: string;
  categoryName: string;
  brand?: string;
  sellingPrice: number;
  originalPrice?: number;
  unit: GroceryUnit;
  stockQty: number;
  minStockLevel: number;
  imageUrl?: string;
  galleryImages?: string[];
  description?: string;
  batchNumber?: string;
  expiryDate?: string;
  isActive: boolean;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  popularityScore?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductCost {
  id: string;
  businessId: string;
  productId: string;
  purchaseCost: number;
  supplierId?: string;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  address?: string;
  city?: string;
  totalPurchases: number;
  totalPaid: number;
  outstandingBalance: number;
  loyaltyPoints: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  contactPerson?: string;
  phone: string;
  city?: string;
  address?: string;
  totalPurchases: number;
  totalPaid: number;
  outstandingPayable: number;
  nextDueDate?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderPaymentMethod = 'cod' | 'cash_at_store' | 'bank_transfer' | 'easypaisa' | 'jazzcash';
export type OrderPaymentStatus = 'unpaid' | 'pending_verification' | 'paid';
export type OrderStatus = 'pending' | 'confirmed' | 'packed' | 'dispatched' | 'delivered' | 'cancelled';

export interface OrderLineItem {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  businessId: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  city: string;
  area?: string;
  notes?: string;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  status: OrderStatus;
  subtotal: number;
  discountAmount?: number;
  deliveryFee: number;
  totalAmount: number;
  itemsCount: number;
  items: OrderLineItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracking {
  id: string;
  businessId: string;
  orderNumber: string;
  phoneLast4: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  totalAmount: number;
  itemsCount: number;
  city: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SalePaymentMethod = 'cash' | 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'credit' | 'split';

export interface Sale {
  id: string;
  businessId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName?: string;
  cashierUid: string;
  cashierName?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidCash: number;
  paidBank: number;
  paidWallet: number;
  creditAmount: number;
  paymentMethod: SalePaymentMethod;
  walletChannel?: 'easypaisa' | 'jazzcash';
  status: 'completed' | 'reversed';
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  itemsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleItem {
  id: string;
  businessId: string;
  saleId: string;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  purchaseCost: number;
  lineTotal: number;
  createdAt?: unknown;
}

export interface InvoiceItemSnapshot {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  businessId: string;
  invoiceNumber: string;
  saleId: string;
  customerName: string;
  customerPhone?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  cashTendered?: number;
  changeReturned?: number;
  paymentMethod: string;
  items: InvoiceItemSnapshot[];
  createdAt?: unknown;
}

export interface Purchase {
  id: string;
  businessId: string;
  invoiceRef: string;
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  paidAmount: number;
  paymentMode: 'cash' | 'bank_transfer' | 'credit' | 'cheque';
  dueDate?: string;
  notes?: string;
  itemsCount: number;
  actorUid: string;
  createdAt?: unknown;
}

export interface StockMovement {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  type: 'received' | 'sold' | 'returned' | 'damaged' | 'adjustment';
  quantityDelta: number;
  previousQty: number;
  newQty: number;
  reason: string;
  referenceId?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  businessId: string;
  category: string;
  title: string;
  amount: number;
  paymentMode: 'cash' | 'bank_transfer' | 'easypaisa' | 'jazzcash';
  date: string;
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface CustomerLedgerEntry {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  type: 'credit_sale' | 'payment' | 'adjustment';
  amount: number;
  paymentMode?: string;
  referenceId?: string;
  notes?: string;
  balanceAfter: number;
  actorUid: string;
  createdAt?: unknown;
}

export interface SupplierLedgerEntry {
  id: string;
  businessId: string;
  supplierId: string;
  supplierName: string;
  type: 'purchase' | 'payment' | 'adjustment';
  amount: number;
  paymentMode?: string;
  chequeNumber?: string;
  dueDate?: string;
  notes?: string;
  balanceAfter: number;
  actorUid: string;
  createdAt?: unknown;
}

export interface CashbookEntry {
  id: string;
  businessId: string;
  date: string;
  type:
    | 'opening'
    | 'cash_sale'
    | 'customer_collection'
    | 'cash_purchase'
    | 'supplier_payment'
    | 'expense'
    | 'refund'
    | 'other_in'
    | 'other_out';
  direction: 'in' | 'out';
  channel: 'cash' | 'bank' | 'easypaisa' | 'jazzcash';
  amount: number;
  description: string;
  referenceId?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface DailyClosing {
  id: string;
  businessId: string;
  date: string;
  openingCash: number;
  totalCashIn: number;
  totalCashOut: number;
  expectedClosingCash: number;
  actualCountedCash: number;
  difference: number;
  status: 'balanced' | 'surplus' | 'shortage';
  notes?: string;
  closedByUid: string;
  createdAt?: unknown;
}

export interface Employee {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  roleTitle: string;
  joiningDate: string;
  monthlySalary: number;
  perAbsenceDeduction: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  businessId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  status: 'present' | 'absent' | 'leave' | 'half_day';
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface SalaryPayment {
  id: string;
  businessId: string;
  employeeId: string;
  employeeName: string;
  month: string;
  type: 'advance' | 'deduction' | 'salary_payout';
  amount: number;
  paymentMode: 'cash' | 'bank_transfer' | 'easypaisa' | 'jazzcash';
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Installment {
  id: string;
  businessId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  itemDescription: string;
  totalAmount: number;
  advancePaid: number;
  totalPaid: number;
  remainingAmount: number;
  installmentAmount: number;
  totalInstallments: number;
  nextDueDate: string;
  status: 'active' | 'completed' | 'overdue';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstallmentPayment {
  id: string;
  businessId: string;
  installmentId: string;
  amount: number;
  paymentMode: 'cash' | 'bank_transfer' | 'easypaisa' | 'jazzcash';
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Offer {
  id: string;
  businessId: string;
  title: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  startDate: string;
  endDate: string;
  featuredProductIds?: string[];
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LoyaltyTransaction {
  id: string;
  businessId: string;
  customerId: string;
  customerPhone: string;
  saleId?: string;
  type: 'earn' | 'redeem';
  points: number;
  amount: number;
  notes?: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  businessId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  isPublished: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  businessId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
