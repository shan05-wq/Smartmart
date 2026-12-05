import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarCheck,
  CreditCard,
  FileText,
  FolderTree,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ALL_ADMIN_MODULES, INDUSTRY_PRESETS } from '../../config/industryModules';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { initializeDemoStoreInFirestore } from '../../services/demoSeed';
import {
  createBusinessWithOwner,
  fetchBusinessMemberships,
  fetchCategories,
  fetchOffers,
  fetchProductCosts,
  fetchProducts,
  fetchTenantCollection,
  type AdminDataset,
} from '../../services/firestoreService';
import type {
  AdminModuleKey,
  AttendanceRecord,
  AuditLog,
  CashbookEntry,
  Customer,
  CustomerLedgerEntry,
  DailyClosing,
  Employee,
  Expense,
  IndustryType,
  Installment,
  InstallmentPayment,
  Invoice,
  LoyaltyTransaction,
  Order,
  Purchase,
  Review,
  SalaryPayment,
  Sale,
  SaleItem,
  StockMovement,
  Supplier,
  SupplierLedgerEntry,
} from '../../types/domain';
import { slugify } from '../../utils/formatters';
import { CashbookExpensesSection } from './CashbookExpensesSection';
import { CatalogInventorySection } from './CatalogInventorySection';
import { CustomersKhataSection } from './CustomersKhataSection';
import { InstallmentsSection } from './InstallmentsSection';
import { MarketingGrowthSection } from './MarketingGrowthSection';
import { OrdersSalesSection } from './OrdersSalesSection';
import { OverviewSection } from './OverviewSection';
import { PosSection } from './PosSection';
import { PurchasesSuppliersSection } from './PurchasesSuppliersSection';
import { ReportsSettingsSection } from './ReportsSettingsSection';
import { StaffPayrollSection } from './StaffPayrollSection';

const EMPTY_DATASET: AdminDataset = {
  categories: [],
  products: [],
  productCosts: {},
  orders: [],
  sales: [],
  saleItems: [],
  invoices: [],
  purchases: [],
  stockMovements: [],
  expenses: [],
  customers: [],
  customerLedger: [],
  suppliers: [],
  supplierLedger: [],
  cashbookEntries: [],
  dailyClosings: [],
  employees: [],
  attendance: [],
  salaryPayments: [],
  installments: [],
  installmentPayments: [],
  offers: [],
  loyaltyTransactions: [],
  reviews: [],
  auditLogs: [],
  memberships: [],
};

const MODULE_ICONS: Record<AdminModuleKey, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  pos: ShoppingCart,
  orders: ShoppingBag,
  sales: Receipt,
  products: Package,
  categories: FolderTree,
  inventory: Boxes,
  purchases: Truck,
  suppliers: Users,
  customers: UserCheck,
  khata: BookOpen,
  cashbook: Wallet,
  expenses: CreditCard,
  employees: Users,
  attendance: CalendarCheck,
  salary: Wallet,
  installments: CreditCard,
  invoices: FileText,
  marketing: Sparkles,
  qrcode: QrCode,
  poster: Sparkles,
  loyalty: Gift,
  reports: BarChart3,
  settings: Settings,
};

export const AdminDashboard: React.FC = () => {
  const {
    user,
    authReady,
    isSuperAdmin,
    memberships,
    authError,
    signInWithGoogle,
    logout,
    refreshMemberships,
    getMembershipForBusiness,
    canAccessModule,
  } = useAuth();
  const {
    businesses,
    activeBusiness,
    isDemoPreviewOnly,
    storeError,
    selectBusinessById,
    refreshStorefront,
    navigate,
    notify,
  } = useStore();

  const [activeModule, setActiveModule] = useState<AdminModuleKey>('overview');
  const [dataset, setDataset] = useState<AdminDataset>(EMPTY_DATASET);
  const [loadingData, setLoadingData] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Onboarding state when Firestore has no store or user has no tenant yet
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [newBizName, setNewBizName] = useState('');
  const [newBizCity, setNewBizCity] = useState('Lahore');
  const [newBizIndustry, setNewBizIndustry] = useState<IndustryType>('grocery');
  const [creatingBiz, setCreatingBiz] = useState(false);

  const activeMembership = getMembershipForBusiness(activeBusiness.id);
  const hasTenantAccess = Boolean(isSuperAdmin || activeMembership);

  // Auto-select a business the user actually belongs to if they aren't superadmin and don't belong to activeBusiness
  useEffect(() => {
    if (!user || isDemoPreviewOnly || isSuperAdmin) return;
    if (!activeMembership && memberships.length > 0) {
      const targetBiz = businesses.find((b) => memberships.some((m) => m.businessId === b.id));
      if (targetBiz) {
        void selectBusinessById(targetBiz.id);
      }
    }
  }, [user, isDemoPreviewOnly, isSuperAdmin, activeMembership, memberships, businesses, selectBusinessById]);

  const loadAdminData = useCallback(async () => {
    if (!user || !user.emailVerified || isDemoPreviewOnly || !hasTenantAccess) {
      setDataset(EMPTY_DATASET);
      return;
    }
    setLoadingData(true);
    const bizId = activeBusiness.id;
    const canViewAudit = Boolean(
      isSuperAdmin || activeMembership?.role === 'owner' || activeMembership?.role === 'manager',
    );
    try {
      const [
        categories,
        products,
        productCosts,
        orders,
        sales,
        saleItems,
        invoices,
        purchases,
        stockMovements,
        expenses,
        customers,
        customerLedger,
        suppliers,
        supplierLedger,
        cashbookEntries,
        dailyClosings,
        employees,
        attendance,
        salaryPayments,
        installments,
        installmentPayments,
        offers,
        loyaltyTransactions,
        reviews,
        auditLogs,
        bizMemberships,
      ] = await Promise.all([
        fetchCategories(bizId, true),
        fetchProducts(bizId, true),
        fetchProductCosts(bizId),
        fetchTenantCollection<Order>('orders', bizId, 300),
        fetchTenantCollection<Sale>('sales', bizId, 500),
        fetchTenantCollection<SaleItem>('saleItems', bizId, 1000),
        fetchTenantCollection<Invoice>('invoices', bizId, 500),
        fetchTenantCollection<Purchase>('purchases', bizId, 300),
        fetchTenantCollection<StockMovement>('stockMovements', bizId, 500),
        fetchTenantCollection<Expense>('expenses', bizId, 500),
        fetchTenantCollection<Customer>('customers', bizId, 300),
        fetchTenantCollection<CustomerLedgerEntry>('customerLedger', bizId, 500),
        fetchTenantCollection<Supplier>('suppliers', bizId, 200),
        fetchTenantCollection<SupplierLedgerEntry>('supplierLedger', bizId, 500),
        fetchTenantCollection<CashbookEntry>('cashbookEntries', bizId, 500),
        fetchTenantCollection<DailyClosing>('dailyClosings', bizId, 120),
        fetchTenantCollection<Employee>('employees', bizId, 150),
        fetchTenantCollection<AttendanceRecord>('attendance', bizId, 500),
        fetchTenantCollection<SalaryPayment>('salaryPayments', bizId, 500),
        fetchTenantCollection<Installment>('installments', bizId),
        fetchTenantCollection<InstallmentPayment>('installmentPayments', bizId),
        fetchOffers(bizId, false),
        fetchTenantCollection<LoyaltyTransaction>('loyaltyTransactions', bizId),
        fetchTenantCollection<Review>('reviews', bizId),
        canViewAudit ? fetchTenantCollection<AuditLog>('auditLogs', bizId, 80) : Promise.resolve([]),
        canViewAudit ? fetchBusinessMemberships(bizId) : Promise.resolve([]),
      ]);

      setDataset({
        categories,
        products,
        productCosts,
        orders,
        sales,
        saleItems,
        invoices,
        purchases,
        stockMovements,
        expenses,
        customers,
        customerLedger,
        suppliers,
        supplierLedger,
        cashbookEntries,
        dailyClosings,
        employees,
        attendance,
        salaryPayments,
        installments,
        installmentPayments,
        offers,
        loyaltyTransactions,
        reviews,
        auditLogs,
        memberships: bizMemberships,
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load store records.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [
    user,
    isDemoPreviewOnly,
    hasTenantAccess,
    activeBusiness.id,
    isSuperAdmin,
    activeMembership?.role,
    notify,
  ]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const visibleModules = useMemo(() => {
    const enabledSet = new Set<AdminModuleKey>(
      activeBusiness.enabledModules?.length
        ? activeBusiness.enabledModules
        : INDUSTRY_PRESETS[activeBusiness.industryType].defaultModules,
    );
    enabledSet.add('settings');
    return ALL_ADMIN_MODULES.filter(
      (m) => enabledSet.has(m.key) && canAccessModule(activeBusiness.id, m.key),
    );
  }, [activeBusiness, canAccessModule]);

  useEffect(() => {
    if (visibleModules.length > 0 && !visibleModules.some((m) => m.key === activeModule)) {
      setActiveModule(visibleModules[0].key);
    }
  }, [visibleModules, activeModule]);

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await initializeDemoStoreInFirestore();
      notify(res.message, 'success');
      await refreshMemberships();
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to initialize demo store.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleCreateFirstBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newBizName.trim()) return;
    const cleanSlug = slugify(newBizName);
    if (!cleanSlug) return;
    setCreatingBiz(true);
    try {
      const bizId = `biz_${cleanSlug.replace(/-/g, '_')}`;
      await createBusinessWithOwner(
        bizId,
        {
          name: newBizName.trim(),
          slug: cleanSlug,
          industryType: newBizIndustry,
          city: newBizCity.trim() || 'Lahore',
          currency: 'PKR',
          primaryColor: '#047857',
          secondaryColor: '#EA580C',
          deliveryFee: 150,
          freeDeliveryThreshold: 3000,
          loyaltySpendUnit: 5000,
          loyaltyPointsPerUnit: 200,
          enabledModules: INDUSTRY_PRESETS[newBizIndustry].defaultModules,
          ownerUid: user.uid,
          isActive: true,
        },
        user.email || '',
        user.displayName || 'Store Owner',
      );
      setNewBizName('');
      notify(`Created ${newBizName.trim()} successfully.`, 'success');
      await refreshMemberships();
      await refreshStorefront(cleanSlug);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create business.', 'error');
    } finally {
      setCreatingBiz(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Verifying authentication session...
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to sign in with Google.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center mx-auto font-bold text-lg">
            S
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">SmartMart Business Admin</h1>
            <p className="text-xs text-slate-500">
              Sign in with your verified Google staff or business owner account to access POS, inventory, Khata, cashbook, and reports.
            </p>
          </div>
          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 text-left">
              {authError}
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-3 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 transition-colors"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full py-2.5 px-4 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
          >
            Return to Public Storefront
          </button>
        </div>
      </div>
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-5 text-center">
          <h1 className="text-xl font-bold text-slate-900">Verified Email Required</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your signed-in account (<span className="font-mono">{user.email}</span>) does not have a
            verified email address. Security rules require verified Google authentication before
            accessing or creating tenant workspaces.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full py-2.5 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800"
            >
              Sign Out & Use Verified Google Account
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-2.5 px-4 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
            >
              Return to Public Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isDemoPreviewOnly || !hasTenantAccess) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Business Workspace Setup</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as <span className="font-mono text-slate-700">{user.email}</span> (UID:{' '}
                <span className="font-mono">{user.uid}</span>)
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-3.5 py-2 border border-slate-300 text-xs font-semibold rounded-lg"
              >
                Public Storefront
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="px-3.5 py-2 border border-rose-200 text-rose-700 text-xs font-semibold rounded-lg"
              >
                Sign Out
              </button>
            </div>
          </div>

          {storeError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
              Firestore connection notice: {storeError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {isDemoPreviewOnly && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Initialize SmartMart Lahore Demo</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your Cloud Firestore database has no active store yet. Click below to create the full SmartMart Lahore supermarket catalog, categories, suppliers, customers, and staff records in Firestore.
                </p>
                <button
                  type="button"
                  disabled={seedingDemo}
                  onClick={handleSeedDemo}
                  className="w-full py-2.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                >
                  {seedingDemo ? 'Initializing Firestore...' : 'Initialize SmartMart Lahore Store'}
                </button>
              </div>
            )}

            <form
              onSubmit={handleCreateFirstBusiness}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 text-xs"
            >
              <h2 className="text-base font-bold text-slate-900">Create New Business Tenant</h2>
              <p className="text-slate-500">
                Launch your own isolated store on the hybrid platform engine (Grocery, Restaurant, Boutique, Mobile Shop, Salon, or Workshop).
              </p>
              <input
                type="text"
                required
                placeholder="Business Name (e.g. Al-Madina Mart)"
                value={newBizName}
                onChange={(e) => setNewBizName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={newBizCity}
                  onChange={(e) => setNewBizCity(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
                <select
                  value={newBizIndustry}
                  onChange={(e) => setNewBizIndustry(e.target.value as IndustryType)}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {Object.values(INDUSTRY_PRESETS).map((p) => (
                    <option key={p.type} value={p.type}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingBiz}
                className="w-full py-2.5 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800"
              >
                {creatingBiz ? 'Creating Store...' : 'Create Store Workspace'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const groupedModules = ALL_ADMIN_MODULES.reduce<Record<string, typeof visibleModules>>(
    (acc, mod) => {
      if (!visibleModules.some((v) => v.key === mod.key)) return acc;
      if (!acc[mod.group]) acc[mod.group] = [];
      acc[mod.group].push(mod);
      return acc;
    },
    {},
  );

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
              {activeBusiness.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">{activeBusiness.name}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {INDUSTRY_PRESETS[activeBusiness.industryType].label}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {Object.entries(groupedModules).map(([group, mods]) => (
            <div key={group} className="space-y-1">
              <div className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {group}
              </div>
              {mods.map((mod) => {
                const Icon = MODULE_ICONS[mod.key];
                const active = activeModule === mod.key;
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => {
                      setActiveModule(mod.key);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 text-xs space-y-2">
          <div className="px-2 py-1">
            <div className="font-semibold text-slate-900 truncate">{user.displayName || user.email}</div>
            <div className="text-[11px] text-slate-500 capitalize">
              Role: {isSuperAdmin ? 'Super Admin' : activeMembership?.role.replace('_', ' ')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full flex items-center justify-center gap-1.5 py-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <select
              value={activeBusiness.id}
              onChange={(e) => void selectBusinessById(e.target.value)}
              className="max-w-[165px] sm:max-w-xs truncate px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
              aria-label="Switch active business"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{loadingData ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(`/store/${activeBusiness.slug}`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white rounded-lg text-xs font-semibold hover:bg-emerald-800"
            >
              <Store className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View Storefront</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeModule === 'overview' && (
            <OverviewSection
              key={activeBusiness.id}
              dataset={dataset}
              onNavigateModule={(m) => setActiveModule(m as AdminModuleKey)}
            />
          )}
          {activeModule === 'pos' && (
            <PosSection
              key={activeBusiness.id}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'orders' || activeModule === 'sales' || activeModule === 'invoices') && (
            <OrdersSalesSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'products' ||
            activeModule === 'categories' ||
            activeModule === 'inventory') && (
            <CatalogInventorySection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'purchases' || activeModule === 'suppliers') && (
            <PurchasesSuppliersSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'customers' || activeModule === 'khata') && (
            <CustomersKhataSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'cashbook' || activeModule === 'expenses') && (
            <CashbookExpensesSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'employees' ||
            activeModule === 'attendance' ||
            activeModule === 'salary') && (
            <StaffPayrollSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {activeModule === 'installments' && (
            <InstallmentsSection
              key={activeBusiness.id}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'marketing' ||
            activeModule === 'qrcode' ||
            activeModule === 'poster' ||
            activeModule === 'loyalty') && (
            <MarketingGrowthSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
          {(activeModule === 'reports' || activeModule === 'settings') && (
            <ReportsSettingsSection
              key={activeBusiness.id}
              mode={activeModule}
              business={activeBusiness}
              dataset={dataset}
              onRefresh={loadAdminData}
            />
          )}
        </main>
      </div>
    </div>
  );
};
