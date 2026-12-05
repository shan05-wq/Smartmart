import { z } from 'zod';

export const pkPhoneSchema = z
  .string()
  .trim()
  .min(7, 'Enter a valid Pakistani phone number')
  .max(30, 'Phone number is too long')
  .regex(/^[0-9+\-\s()]{7,30}$/, 'Use digits only (e.g. 0300-1234567)');

export const checkoutOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Customer name is required').max(120),
  customerPhone: pkPhoneSchema,
  deliveryAddress: z.string().trim().min(3, 'Delivery address is required').max(300),
  city: z.string().trim().min(2, 'City is required').max(80),
  area: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
  paymentMethod: z.enum(['cod', 'cash_at_store', 'bank_transfer', 'easypaisa', 'jazzcash']),
});

export const productFormSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(140),
  sku: z.string().trim().min(1, 'SKU is required').max(64),
  barcode: z.string().trim().max(64).optional().default(''),
  categoryId: z.string().trim().min(1, 'Category is required').max(128),
  brand: z.string().trim().max(80).optional().default(''),
  sellingPrice: z.coerce.number().min(0, 'Price must be >= 0'),
  originalPrice: z.coerce.number().min(0).optional(),
  purchaseCost: z.coerce.number().min(0, 'Purchase cost must be >= 0'),
  unit: z.enum(['kg', 'gram', 'litre', 'ml', 'packet', 'dozen', 'piece']),
  stockQty: z.coerce.number().min(0, 'Stock cannot be negative'),
  minStockLevel: z.coerce.number().min(0, 'Minimum stock must be >= 0'),
  imageUrl: z.string().trim().max(500).optional().default(''),
  description: z.string().trim().max(800).optional().default(''),
  batchNumber: z.string().trim().max(60).optional().default(''),
  expiryDate: z.string().trim().max(30).optional().default(''),
  isActive: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
});

export const businessSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens'),
  industryType: z.enum(['grocery', 'restaurant', 'cafe', 'boutique', 'mobile_shop', 'electronics', 'salon', 'workshop']),
  description: z.string().trim().max(600).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  whatsappNumber: z.string().trim().max(30).optional().default(''),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().max(300).optional().default(''),
  mapsUrl: z.string().trim().max(500).optional().default(''),
  mapsReviewUrl: z.string().trim().max(500).optional().default(''),
  openingHours: z.string().trim().max(40).optional().default('08:00 AM'),
  closingHours: z.string().trim().max(40).optional().default('11:00 PM'),
  currency: z.string().trim().min(1).max(10).default('PKR'),
  deliveryFee: z.coerce.number().min(0),
  freeDeliveryThreshold: z.coerce.number().min(0),
  taxRatePercent: z.coerce.number().min(0).max(100),
  loyaltySpendUnit: z.coerce.number().min(0),
  loyaltyPointsPerUnit: z.coerce.number().min(0),
  announcementText: z.string().trim().max(200).optional().default(''),
});

export const customerFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  phone: pkPhoneSchema,
  address: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(80).optional().default('Lahore'),
});

export const supplierFormSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(140),
  contactPerson: z.string().trim().max(120).optional().default(''),
  phone: pkPhoneSchema,
  city: z.string().trim().max(80).optional().default('Lahore'),
  address: z.string().trim().max(300).optional().default(''),
  nextDueDate: z.string().trim().max(30).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

export const expenseFormSchema = z.object({
  category: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(140),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  paymentMode: z.enum(['cash', 'bank_transfer', 'easypaisa', 'jazzcash']),
  date: z.string().trim().min(8).max(20),
  notes: z.string().trim().max(300).optional().default(''),
});

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  description: z.string().trim().max(300).optional().default(''),
});

export const stockAdjustmentSchema = z.object({
  productId: z.string().trim().min(1, 'Select a product'),
  type: z.enum(['received', 'sold', 'returned', 'damaged', 'adjustment']),
  quantity: z.coerce.number().refine((n) => Number.isFinite(n) && n !== 0, 'Quantity must be non-zero'),
  reason: z.string().trim().min(2, 'Enter a reason for this stock movement').max(300),
});

export const cashbookEntrySchema = z.object({
  date: z.string().trim().min(8).max(20),
  type: z.enum(['opening', 'cash_sale', 'customer_collection', 'cash_purchase', 'supplier_payment', 'expense', 'refund', 'other_in', 'other_out']),
  channel: z.enum(['cash', 'bank', 'easypaisa', 'jazzcash']),
  amount: z.coerce.number().min(0, 'Amount cannot be negative'),
  description: z.string().trim().min(1, 'Description is required').max(300),
});

export const employeeFormSchema = z.object({
  name: z.string().trim().min(1, 'Employee name is required').max(120),
  phone: pkPhoneSchema,
  roleTitle: z.string().trim().min(1, 'Role title is required').max(80),
  joiningDate: z.string().trim().min(8).max(20),
  monthlySalary: z.coerce.number().min(0, 'Monthly salary cannot be negative'),
  perAbsenceDeduction: z.coerce.number().min(0, 'Per-absence deduction cannot be negative'),
  isActive: z.boolean().default(true),
});

export const dailyClosingSchema = z.object({
  date: z.string().trim().min(8).max(20),
  actualCountedCash: z.coerce.number().min(0, 'Counted cash cannot be negative'),
  notes: z.string().trim().max(400).optional().default(''),
});

