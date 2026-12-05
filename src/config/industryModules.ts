import type { AdminModuleKey, GroceryUnit, IndustryType, StaffRole } from '../types/domain';

export interface IndustryPreset {
  type: IndustryType;
  label: string;
  catalogLabel: string;
  orderLabel: string;
  defaultUnits: GroceryUnit[];
  defaultModules: AdminModuleKey[];
}

export const ALL_ADMIN_MODULES: { key: AdminModuleKey; label: string; group: string }[] = [
  { key: 'overview', label: 'Overview', group: 'Core' },
  { key: 'pos', label: 'Point of Sale (POS)', group: 'Core' },
  { key: 'orders', label: 'Online Orders', group: 'Core' },
  { key: 'sales', label: 'Sales', group: 'Core' },
  { key: 'products', label: 'Products', group: 'Catalog & Stock' },
  { key: 'categories', label: 'Categories', group: 'Catalog & Stock' },
  { key: 'inventory', label: 'Inventory', group: 'Catalog & Stock' },
  { key: 'purchases', label: 'Purchases', group: 'Catalog & Stock' },
  { key: 'suppliers', label: 'Suppliers', group: 'Catalog & Stock' },
  { key: 'customers', label: 'Customers', group: 'Ledgers & Cash' },
  { key: 'khata', label: 'Customer Khata', group: 'Ledgers & Cash' },
  { key: 'cashbook', label: 'Cashbook', group: 'Ledgers & Cash' },
  { key: 'expenses', label: 'Expenses', group: 'Ledgers & Cash' },
  { key: 'employees', label: 'Employees', group: 'Staff & Payroll' },
  { key: 'attendance', label: 'Attendance', group: 'Staff & Payroll' },
  { key: 'salary', label: 'Salary & Advances', group: 'Staff & Payroll' },
  { key: 'installments', label: 'Installments', group: 'Finance & Docs' },
  { key: 'invoices', label: 'Invoices', group: 'Finance & Docs' },
  { key: 'marketing', label: 'Marketing & Offers', group: 'Growth' },
  { key: 'qrcode', label: 'QR Code Generator', group: 'Growth' },
  { key: 'poster', label: 'Poster Generator', group: 'Growth' },
  { key: 'loyalty', label: 'Loyalty Program', group: 'Growth' },
  { key: 'reports', label: 'Reports', group: 'Governance' },
  { key: 'settings', label: 'Settings', group: 'Governance' },
];

export const INDUSTRY_PRESETS: Record<IndustryType, IndustryPreset> = {
  grocery: {
    type: 'grocery',
    label: 'Grocery & Supermarket',
    catalogLabel: 'Grocery Catalog',
    orderLabel: 'Grocery Delivery',
    defaultUnits: ['kg', 'gram', 'litre', 'ml', 'packet', 'dozen', 'piece'],
    defaultModules: ALL_ADMIN_MODULES.map((m) => m.key),
  },
  restaurant: {
    type: 'restaurant',
    label: 'Restaurant & Takeaway',
    catalogLabel: 'Menu Items',
    orderLabel: 'Food Order',
    defaultUnits: ['piece', 'packet', 'litre', 'kg'],
    defaultModules: [
      'overview', 'pos', 'orders', 'sales', 'products', 'categories', 'inventory',
      'purchases', 'suppliers', 'customers', 'cashbook', 'expenses', 'employees',
      'attendance', 'salary', 'invoices', 'marketing', 'qrcode', 'poster', 'loyalty', 'reports', 'settings',
    ],
  },
  cafe: {
    type: 'cafe',
    label: 'Cafe & Bakery',
    catalogLabel: 'Bakery & Drinks',
    orderLabel: 'Cafe Order',
    defaultUnits: ['piece', 'packet', 'ml', 'gram'],
    defaultModules: [
      'overview', 'pos', 'orders', 'sales', 'products', 'categories', 'inventory',
      'customers', 'cashbook', 'expenses', 'employees', 'attendance', 'salary',
      'invoices', 'marketing', 'qrcode', 'poster', 'loyalty', 'reports', 'settings',
    ],
  },
  boutique: {
    type: 'boutique',
    label: 'Boutique & Apparel',
    catalogLabel: 'Apparel Collection',
    orderLabel: 'Boutique Order',
    defaultUnits: ['piece', 'packet'],
    defaultModules: [
      'overview', 'pos', 'orders', 'sales', 'products', 'categories', 'inventory',
      'purchases', 'suppliers', 'customers', 'khata', 'cashbook', 'expenses',
      'invoices', 'marketing', 'qrcode', 'poster', 'loyalty', 'reports', 'settings',
    ],
  },
  mobile_shop: {
    type: 'mobile_shop',
    label: 'Mobile & Accessories Shop',
    catalogLabel: 'Devices & Accessories',
    orderLabel: 'Store Order',
    defaultUnits: ['piece', 'packet'],
    defaultModules: ALL_ADMIN_MODULES.map((m) => m.key),
  },
  electronics: {
    type: 'electronics',
    label: 'Electronics & Appliances',
    catalogLabel: 'Appliances Catalog',
    orderLabel: 'Electronics Order',
    defaultUnits: ['piece'],
    defaultModules: ALL_ADMIN_MODULES.map((m) => m.key),
  },
  salon: {
    type: 'salon',
    label: 'Salon & Wellness Studio',
    catalogLabel: 'Services & Care',
    orderLabel: 'Booking & Products',
    defaultUnits: ['piece', 'ml', 'packet'],
    defaultModules: [
      'overview', 'pos', 'sales', 'products', 'categories', 'customers', 'cashbook',
      'expenses', 'employees', 'attendance', 'salary', 'invoices', 'marketing',
      'qrcode', 'loyalty', 'reports', 'settings',
    ],
  },
  workshop: {
    type: 'workshop',
    label: 'Auto & Service Workshop',
    catalogLabel: 'Parts & Service',
    orderLabel: 'Service Order',
    defaultUnits: ['piece', 'litre', 'packet'],
    defaultModules: [
      'overview', 'pos', 'sales', 'products', 'categories', 'inventory', 'purchases',
      'suppliers', 'customers', 'khata', 'cashbook', 'expenses', 'employees',
      'attendance', 'salary', 'invoices', 'reports', 'settings',
    ],
  },
};

export const ROLE_DEFAULT_MODULES: Record<StaffRole, AdminModuleKey[]> = {
  owner: ALL_ADMIN_MODULES.map((m) => m.key),
  manager: ALL_ADMIN_MODULES.filter((m) => m.key !== 'settings').map((m) => m.key),
  cashier: ['overview', 'pos', 'orders', 'sales', 'customers', 'khata', 'cashbook', 'expenses', 'installments', 'invoices', 'loyalty'],
  inventory_staff: ['overview', 'products', 'categories', 'inventory', 'purchases', 'suppliers'],
};

export const DEFAULT_BUSINESS_ID = 'biz_smartmart_lahore';
export const DEFAULT_BUSINESS_SLUG = 'smartmart-lahore';
