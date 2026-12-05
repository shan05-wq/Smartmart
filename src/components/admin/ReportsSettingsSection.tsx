import React, { useMemo, useState } from 'react';
import { Building2, Download, Plus, Printer, ShieldCheck, Star, Upload } from 'lucide-react';
import { ALL_ADMIN_MODULES, INDUSTRY_PRESETS, ROLE_DEFAULT_MODULES } from '../../config/industryModules';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { initializeDemoStoreInFirestore } from '../../services/demoSeed';
import {
  createBusinessWithOwner,
  saveReview,
  saveStaffMembership,
  toggleReviewPublished,
  updateBusinessSettings,
  uploadBusinessImage,
  type AdminDataset,
} from '../../services/firestoreService';
import type { AdminModuleKey, Business, IndustryType, StaffRole } from '../../types/domain';
import { calculateInventoryValuation, calculateProfitAndLoss } from '../../utils/calculations';
import {
  downloadCsv,
  formatKarachiDateTime,
  formatPKR,
  getKarachiDateISO,
  slugify,
} from '../../utils/formatters';
import { businessSettingsSchema } from '../../utils/validation';

interface ReportsSettingsSectionProps {
  mode: 'reports' | 'settings';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

type ReportTab =
  | 'sales'
  | 'pnl'
  | 'expenses'
  | 'products'
  | 'inventory'
  | 'khata'
  | 'suppliers'
  | 'staff'
  | 'cashbook';

export const ReportsSettingsSection: React.FC<ReportsSettingsSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { user, isSuperAdmin, refreshMemberships } = useAuth();
  const { notify, refreshStorefront } = useStore();
  const todayISO = getKarachiDateISO();

  // Reports state
  const [reportTab, setReportTab] = useState<ReportTab>('sales');
  const [periodFilter, setPeriodFilter] = useState<'all' | '7d' | '30d'>('30d');

  // Settings: Branding & Storefront state
  const [name, setName] = useState(business.name);
  const [slug, setSlug] = useState(business.slug);
  const [industryType, setIndustryType] = useState<IndustryType>(business.industryType);
  const [description, setDescription] = useState(business.description || '');
  const [phone, setPhone] = useState(business.phone || '');
  const [whatsappNumber, setWhatsappNumber] = useState(business.whatsappNumber || '');
  const [city, setCity] = useState(business.city || '');
  const [address, setAddress] = useState(business.address || '');
  const [mapsUrl, setMapsUrl] = useState(business.mapsUrl || '');
  const [mapsReviewUrl, setMapsReviewUrl] = useState(business.mapsReviewUrl || '');
  const [openingHours, setOpeningHours] = useState(business.openingHours || '08:00 AM');
  const [closingHours, setClosingHours] = useState(business.closingHours || '11:30 PM');
  const [announcementText, setAnnouncementText] = useState(business.announcementText || '');
  const [primaryColor, setPrimaryColor] = useState(business.primaryColor || '#047857');
  const [secondaryColor, setSecondaryColor] = useState(business.secondaryColor || '#EA580C');
  const [logoUrl, setLogoUrl] = useState(business.logoUrl || '');
  const [deliveryFee, setDeliveryFee] = useState(String(business.deliveryFee ?? 150));
  const [freeThreshold, setFreeThreshold] = useState(String(business.freeDeliveryThreshold ?? 3000));
  const [taxRatePercent, setTaxRatePercent] = useState(String(business.taxRatePercent ?? 0));
  const [deliveryAreasText, setDeliveryAreasText] = useState(
    (business.deliveryAreas || []).join(', '),
  );
  const [enabledModules, setEnabledModules] = useState<AdminModuleKey[]>(
    business.enabledModules?.length
      ? business.enabledModules
      : INDUSTRY_PRESETS[business.industryType].defaultModules,
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Reviews creation
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState('5');
  const [revComment, setRevComment] = useState('');
  const [savingRev, setSavingRev] = useState(false);

  // Staff RBAC invitation/assignment
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('cashier');
  const [staffModules, setStaffModules] = useState<AdminModuleKey[]>(ROLE_DEFAULT_MODULES.cashier);
  const [savingStaff, setSavingStaff] = useState(false);

  // Create New Business Tenant
  const [newBizName, setNewBizName] = useState('');
  const [newBizSlug, setNewBizSlug] = useState('');
  const [newBizCity, setNewBizCity] = useState('Lahore');
  const [newBizIndustry, setNewBizIndustry] = useState<IndustryType>('restaurant');
  const [creatingBiz, setCreatingBiz] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const reportMetrics = useMemo(() => {
    const cutoff = new Date();
    if (periodFilter === '7d') cutoff.setDate(cutoff.getDate() - 7);
    if (periodFilter === '30d') cutoff.setDate(cutoff.getDate() - 30);
    const cutoffISO = periodFilter === 'all' ? '1970-01-01' : getKarachiDateISO(cutoff);

    const pnl = calculateProfitAndLoss({
      sales: dataset.sales,
      saleItems: dataset.saleItems,
      expenses: dataset.expenses,
      salaryPayments: dataset.salaryPayments,
      startDateISO: cutoffISO,
      endDateISO: '9999-12-31',
    });

    const expenseByCat: Record<string, number> = {};
    pnl.filteredExpenses.forEach((e) => {
      expenseByCat[e.category] = (expenseByCat[e.category] || 0) + e.amount;
    });

    const productSalesAgg: Record<string, { name: string; qty: number; rev: number }> = {};
    pnl.activeSaleItems.forEach((si) => {
      if (!productSalesAgg[si.productId]) {
        productSalesAgg[si.productId] = { name: si.productName, qty: 0, rev: 0 };
      }
      productSalesAgg[si.productId].qty += si.quantity;
      productSalesAgg[si.productId].rev += si.lineTotal;
    });

    const valuation = calculateInventoryValuation(dataset.products, dataset.productCosts, todayISO);

    return {
      sales: pnl.sales,
      totalRevenue: pnl.totalRevenue,
      totalDiscounts: pnl.totalDiscounts,
      totalCredit: pnl.totalCredit,
      totalCashCollected: pnl.totalCashCollected,
      cogs: pnl.cogs,
      grossProfit: pnl.grossProfit,
      totalExpenses: pnl.totalExpenses,
      salaryOut: pnl.salaryOut,
      netProfit: pnl.netProfitAfterPayroll,
      expenseByCat,
      productSalesAgg,
      invCostVal: valuation.costValue,
      invRetailVal: valuation.retailValue,
    };
  }, [dataset, periodFilter, todayISO]);

  const handleExportCurrentReport = () => {
    if (reportTab === 'sales') {
      downloadCsv(
        `${business.slug}-sales-report-${todayISO}.csv`,
        ['Invoice #', 'Customer', 'Method', 'Subtotal', 'Discount', 'Total', 'Paid', 'Credit'],
        reportMetrics.sales.map((s) => [
          s.invoiceNumber,
          s.customerName || 'Walk-in',
          s.paymentMethod,
          s.subtotal,
          s.discountAmount,
          s.totalAmount,
          s.paidCash + s.paidBank + s.paidWallet,
          s.creditAmount,
        ]),
      );
    } else if (reportTab === 'inventory') {
      downloadCsv(
        `${business.slug}-inventory-valuation-${todayISO}.csv`,
        ['SKU', 'Product', 'Stock Qty', 'Unit', 'Purchase Cost', 'Selling Price', 'Cost Value', 'Retail Value'],
        dataset.products.map((p) => {
          const cost = dataset.productCosts[p.id]?.purchaseCost ?? 0;
          return [
            p.sku,
            p.name,
            p.stockQty,
            p.unit,
            cost,
            p.sellingPrice,
            Number((p.stockQty * cost).toFixed(2)),
            Number((p.stockQty * p.sellingPrice).toFixed(2)),
          ];
        }),
      );
    } else if (reportTab === 'khata') {
      downloadCsv(
        `${business.slug}-customer-khata-${todayISO}.csv`,
        ['Customer', 'Phone', 'Total Purchases', 'Total Paid', 'Outstanding Balance', 'Loyalty Points'],
        dataset.customers.map((c) => [
          c.name,
          c.phone,
          c.totalPurchases,
          c.totalPaid,
          c.outstandingBalance,
          c.loyaltyPoints,
        ]),
      );
    } else if (reportTab === 'suppliers') {
      downloadCsv(
        `${business.slug}-supplier-payables-${todayISO}.csv`,
        ['Supplier', 'Phone', 'Total Purchases', 'Total Paid', 'Outstanding Payable', 'Next Due'],
        dataset.suppliers.map((s) => [
          s.name,
          s.phone,
          s.totalPurchases,
          s.totalPaid,
          s.outstandingPayable,
          s.nextDueDate || '',
        ]),
      );
    } else if (reportTab === 'expenses') {
      downloadCsv(
        `${business.slug}-expenses-${todayISO}.csv`,
        ['Date', 'Category', 'Title', 'Payment Mode', 'Amount'],
        dataset.expenses.map((e) => [e.date, e.category, e.title, e.paymentMode, e.amount]),
      );
    } else {
      downloadCsv(
        `${business.slug}-pnl-summary-${todayISO}.csv`,
        ['Metric', 'Amount (PKR)'],
        [
          ['Total Revenue', reportMetrics.totalRevenue],
          ['Cost of Goods Sold', reportMetrics.cogs],
          ['Gross Profit', reportMetrics.grossProfit],
          ['Operating Expenses', reportMetrics.totalExpenses],
          ['Payroll Payouts', reportMetrics.salaryOut],
          ['Net Profit', reportMetrics.netProfit],
        ],
      );
    }
  };

  if (mode === 'reports') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Business Reports & Exports</h1>
            <p className="text-xs text-slate-500">
              Real-time accounting summaries derived exclusively from your Firestore ledgers
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as 'all' | '7d' | '30d')}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All Recorded History</option>
            </select>
            <button
              type="button"
              onClick={handleExportCurrentReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-xs font-semibold rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'sales', label: 'Sales Ledger' },
              { id: 'pnl', label: 'Profit & Loss' },
              { id: 'expenses', label: 'Expense Breakdown' },
              { id: 'products', label: 'Top & Slow Products' },
              { id: 'inventory', label: 'Inventory Valuation' },
              { id: 'khata', label: 'Customer Khata' },
              { id: 'suppliers', label: 'Supplier Payables' },
              { id: 'staff', label: 'Staff & Payroll' },
              { id: 'cashbook', label: 'Cashbook & Closings' },
            ] as { id: ReportTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                reportTab === t.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {reportTab === 'pnl' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 max-w-2xl text-sm">
            <h2 className="text-base font-bold text-slate-900">Profit & Loss Statement</h2>
            <div className="divide-y divide-slate-100">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Gross Sales Revenue</span>
                <span className="font-mono font-semibold">{formatPKR(reportMetrics.totalRevenue)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Cost of Goods Sold (COGS)</span>
                <span className="font-mono text-rose-700">-{formatPKR(reportMetrics.cogs)}</span>
              </div>
              <div className="py-2.5 flex justify-between font-semibold">
                <span className="text-slate-900">Gross Profit</span>
                <span className="font-mono text-emerald-700">{formatPKR(reportMetrics.grossProfit)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Operating Expenses</span>
                <span className="font-mono text-rose-700">-{formatPKR(reportMetrics.totalExpenses)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Staff Salaries & Advances Paid</span>
                <span className="font-mono text-rose-700">-{formatPKR(reportMetrics.salaryOut)}</span>
              </div>
              <div className="py-3 flex justify-between text-base font-bold border-t border-slate-200">
                <span>Estimated Net Profit</span>
                <span
                  className={`font-mono ${
                    reportMetrics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatPKR(reportMetrics.netProfit)}
                </span>
              </div>
            </div>
          </div>
        )}

        {reportTab === 'sales' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Invoice #</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold text-right">Collected</th>
                  <th className="py-3 px-4 font-semibold text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportMetrics.sales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-mono font-semibold">{s.invoiceNumber}</td>
                    <td className="py-3 px-4">{s.customerName || 'Walk-in'}</td>
                    <td className="py-3 px-4 capitalize">{s.paymentMethod.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(s.totalAmount)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-700">
                      {formatPKR(s.paidCash + s.paidBank + s.paidWallet)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-orange-700">
                      {formatPKR(s.creditAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'expenses' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Expenses by Category</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {Object.entries(reportMetrics.expenseByCat).map(([cat, amt]) => (
                <div key={cat} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-xs text-slate-500">{cat}</div>
                  <div className="text-base font-bold font-mono text-slate-900 mt-1">{formatPKR(amt)}</div>
                </div>
              ))}
              {Object.keys(reportMetrics.expenseByCat).length === 0 && (
                <p className="text-xs text-slate-500 col-span-full">No expenses in selected range.</p>
              )}
            </div>
          </div>
        )}

        {reportTab === 'products' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-4 font-semibold text-right">Qty Sold</th>
                  <th className="py-3 px-4 font-semibold text-right">Sales Revenue</th>
                  <th className="py-3 px-4 font-semibold text-right">Remaining Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.products
                  .map((p) => {
                    const agg = reportMetrics.productSalesAgg[p.id];
                    return { p, qty: agg?.qty ?? 0, rev: agg?.rev ?? 0 };
                  })
                  .sort((a, b) => b.qty - a.qty)
                  .map(({ p, qty, rev }) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-3 px-4 text-right font-mono">{qty} {p.unit}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatPKR(rev)}</td>
                      <td className="py-3 px-4 text-right font-mono">{p.stockQty} {p.unit}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'inventory' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Total Stock Cost Valuation</div>
                <div className="text-xl font-bold font-mono text-slate-900 mt-1">
                  {formatPKR(reportMetrics.invCostVal)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Potential Retail Stock Value</div>
                <div className="text-xl font-bold font-mono text-emerald-700 mt-1">
                  {formatPKR(reportMetrics.invRetailVal)}
                </div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">SKU / Name</th>
                    <th className="py-3 px-4 font-semibold text-right">Stock</th>
                    <th className="py-3 px-4 font-semibold text-right">Unit Cost</th>
                    <th className="py-3 px-4 font-semibold text-right">Stock Cost Value</th>
                    <th className="py-3 px-4 font-semibold text-right">Retail Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.products.map((p) => {
                    const cost = dataset.productCosts[p.id]?.purchaseCost ?? 0;
                    return (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-semibold">{p.name}</td>
                        <td className="py-3 px-4 text-right font-mono">{p.stockQty} {p.unit}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatPKR(cost)}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatPKR(p.stockQty * cost)}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {formatPKR(p.stockQty * p.sellingPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportTab === 'khata' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Billed</th>
                  <th className="py-3 px-4 font-semibold text-right">Paid</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-semibold">{c.name}</td>
                    <td className="py-3 px-4 font-mono">{c.phone}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(c.totalPurchases)}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(c.totalPaid)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-orange-700">
                      {formatPKR(c.outstandingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'suppliers' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Supplier</th>
                  <th className="py-3 px-4 font-semibold text-right">Purchases</th>
                  <th className="py-3 px-4 font-semibold text-right">Paid</th>
                  <th className="py-3 px-4 font-semibold text-right">Payable</th>
                  <th className="py-3 px-4 font-semibold">Next Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-semibold">{s.name}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(s.totalPurchases)}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(s.totalPaid)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-700">
                      {formatPKR(s.outstandingPayable)}
                    </td>
                    <td className="py-3 px-4 font-mono">{s.nextDueDate || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'staff' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Month</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Mode</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.salaryPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold">{p.employeeName}</td>
                    <td className="py-3 px-4 font-mono">{p.month}</td>
                    <td className="py-3 px-4 capitalize">{p.type.replace('_', ' ')}</td>
                    <td className="py-3 px-4 capitalize">{p.paymentMode.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold">{formatPKR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'cashbook' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Closing Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Opening</th>
                  <th className="py-3 px-4 font-semibold text-right">Cash In</th>
                  <th className="py-3 px-4 font-semibold text-right">Cash Out</th>
                  <th className="py-3 px-4 font-semibold text-right">Expected</th>
                  <th className="py-3 px-4 font-semibold text-right">Counted</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.dailyClosings.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono">{c.date}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(c.openingCash)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-700">{formatPKR(c.totalCashIn)}</td>
                    <td className="py-3 px-4 text-right font-mono text-rose-700">{formatPKR(c.totalCashOut)}</td>
                    <td className="py-3 px-4 text-right font-mono">{formatPKR(c.expectedClosingCash)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold">{formatPKR(c.actualCountedCash)}</td>
                    <td className="py-3 px-4 capitalize font-semibold">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // Settings Mode
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = slugify(slug) || business.slug;
    const parsed = businessSettingsSchema.safeParse({
      name,
      slug: cleanSlug,
      industryType,
      description,
      phone,
      whatsappNumber,
      city,
      address,
      mapsUrl,
      mapsReviewUrl,
      openingHours,
      closingHours,
      currency: business.currency || 'PKR',
      deliveryFee,
      freeDeliveryThreshold: freeThreshold,
      taxRatePercent,
      loyaltySpendUnit: business.loyaltySpendUnit ?? 5000,
      loyaltyPointsPerUnit: business.loyaltyPointsPerUnit ?? 200,
      announcementText,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check business settings fields.', 'error');
      return;
    }

    setSavingSettings(true);
    try {
      await updateBusinessSettings(business.id, {
        name: parsed.data.name,
        slug: parsed.data.slug,
        industryType: parsed.data.industryType,
        logoUrl: logoUrl.trim(),
        primaryColor,
        secondaryColor,
        description: parsed.data.description,
        phone: parsed.data.phone,
        whatsappNumber: parsed.data.whatsappNumber,
        city: parsed.data.city,
        address: parsed.data.address,
        mapsUrl: parsed.data.mapsUrl,
        mapsReviewUrl: parsed.data.mapsReviewUrl,
        openingHours: parsed.data.openingHours,
        closingHours: parsed.data.closingHours,
        announcementText: parsed.data.announcementText,
        deliveryFee: parsed.data.deliveryFee,
        freeDeliveryThreshold: parsed.data.freeDeliveryThreshold,
        taxRatePercent: parsed.data.taxRatePercent,
        deliveryAreas: deliveryAreasText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        enabledModules: Array.from(new Set([...enabledModules, 'settings'])),
      });
      notify('Business branding & module configuration saved.', 'success');
      await refreshStorefront();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revName.trim() || !revComment.trim()) return;
    setSavingRev(true);
    try {
      await saveReview(business.id, {
        reviewerName: revName.trim(),
        rating: Math.min(5, Math.max(1, Number(revRating) || 5)),
        comment: revComment.trim(),
        isPublished: true,
      });
      setRevName('');
      setRevComment('');
      notify('Verified customer review added.', 'success');
      await onRefresh();
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add review.', 'error');
    } finally {
      setSavingRev(false);
    }
  };

  const handleToggleReview = async (reviewId: string, current: boolean) => {
    try {
      await toggleReviewPublished(business.id, reviewId, !current);
      notify('Review visibility updated.', 'success');
      await onRefresh();
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to toggle review.', 'error');
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUid.trim() || !staffEmail.trim()) return;
    setSavingStaff(true);
    try {
      await saveStaffMembership({
        businessId: business.id,
        userUid: staffUid.trim(),
        userEmail: staffEmail.trim(),
        displayName: staffName.trim() || staffEmail.trim(),
        role: staffRole,
        allowedModules: staffModules,
        isActive: true,
      });
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      notify('Staff access & RBAC permissions saved.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save staff member.', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleCreateTenantBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newBizName.trim()) return;
    const cleanSlug = slugify(newBizSlug || newBizName);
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
        user.displayName || 'Business Owner',
      );
      setNewBizName('');
      setNewBizSlug('');
      notify(`Created tenant store ${newBizName.trim()} (${INDUSTRY_PRESETS[newBizIndustry].label}).`, 'success');
      await refreshMemberships();
      await refreshStorefront(cleanSlug);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create business.', 'error');
    } finally {
      setCreatingBiz(false);
    }
  };

  const handleSeedDemoStore = async () => {
    setSeedingDemo(true);
    try {
      const res = await initializeDemoStoreInFirestore();
      notify(res.message, 'success');
      await refreshMemberships();
      await refreshStorefront();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Demo initialization failed.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Settings, Modules & Multi-Tenant Engine</h1>
          <p className="text-xs text-slate-500">
            Configure branding, industry preset modules, staff RBAC permissions, customer reviews, and new tenant businesses
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            disabled={seedingDemo}
            onClick={handleSeedDemoStore}
            className="px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800"
          >
            {seedingDemo ? 'Initializing...' : 'Initialize SmartMart Lahore Demo Store'}
          </button>
        )}
      </div>

      {/* Store Branding & Hybrid Modules */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-emerald-700" />
          Store Branding, Delivery & Industry Preset ({business.id})
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-slate-600 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Public Slug (/store/:slug)</label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Industry Preset</label>
            <select
              value={industryType}
              onChange={(e) => {
                const next = e.target.value as IndustryType;
                setIndustryType(next);
                setEnabledModules(INDUSTRY_PRESETS[next].defaultModules);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {Object.values(INDUSTRY_PRESETS).map((p) => (
                <option key={p.type} value={p.type}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">WhatsApp Order Number</label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">City</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-slate-600 mb-1">Street Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Store Logo</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Logo URL"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
              />
              <label className="px-2.5 py-2 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const url = await uploadBusinessImage(business.id, 'branding', file);
                      setLogoUrl(url);
                      notify('Logo uploaded to Firebase Storage.', 'success');
                    } catch {
                      notify('Logo upload failed.', 'error');
                    }
                  }}
                />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Opening / Closing Hours</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={closingHours}
                onChange={(e) => setClosingHours(e.target.value)}
                className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Delivery Fee / Free Threshold / POS Tax (%)</label>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                title="Delivery Fee (PKR)"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
                className="w-1/3 px-2 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <input
                type="number"
                min="0"
                title="Free Delivery Threshold (PKR)"
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                className="w-1/3 px-2 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                title="POS Tax Rate (%)"
                placeholder="Tax %"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className="w-1/3 px-2 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Brand Colors (Primary / Accent)</label>
            <div className="flex gap-2 items-center">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-8 w-12 rounded border border-slate-300"
              />
              <input
                type="color"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                className="h-8 w-12 rounded border border-slate-300"
              />
            </div>
          </div>
          <div className="md:col-span-3">
            <label className="block text-slate-600 mb-1">Announcement Bar Message</label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-slate-600 mb-1">Delivery Areas (comma-separated)</label>
            <input
              type="text"
              value={deliveryAreasText}
              onChange={(e) => setDeliveryAreasText(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Google Maps Location URL</label>
            <input
              type="url"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Google Review Submission URL</label>
            <input
              type="url"
              value={mapsReviewUrl}
              onChange={(e) => setMapsReviewUrl(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Storefront Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <div className="font-semibold text-slate-900 mb-2">Enabled Business Modules</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {ALL_ADMIN_MODULES.map((mod) => (
              <label
                key={mod.key}
                className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={enabledModules.includes(mod.key)}
                  disabled={mod.key === 'settings'}
                  onChange={(e) => {
                    setEnabledModules((prev) =>
                      e.target.checked ? [...prev, mod.key] : prev.filter((k) => k !== mod.key),
                    );
                  }}
                />
                <span className="truncate">{mod.label}</span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="px-5 py-2.5 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800"
        >
          {savingSettings ? 'Saving Settings...' : 'Save Business Settings'}
        </button>
      </form>

      {/* Staff RBAC & New Tenant Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveStaff} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Staff Members & Role-Based Permissions (RBAC)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Staff Firebase UID *"
              value={staffUid}
              onChange={(e) => setStaffUid(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="email"
              required
              placeholder="Staff Email *"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Staff Name"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <select
              value={staffRole}
              onChange={(e) => {
                const role = e.target.value as StaffRole;
                setStaffRole(role);
                setStaffModules(ROLE_DEFAULT_MODULES[role]);
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="owner">Owner</option>
              <option value="manager">Manager</option>
              <option value="cashier">Cashier</option>
              <option value="inventory_staff">Inventory Staff</option>
            </select>
          </div>
          <div className="text-[11px] text-slate-500">
            Active memberships: {dataset.memberships.length}. Cashiers and inventory staff receive scoped module access.
          </div>
          <button type="submit" disabled={savingStaff} className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg">
            {savingStaff ? 'Saving...' : 'Assign Staff Membership'}
          </button>

          <div className="divide-y divide-slate-100 pt-2">
            {dataset.memberships.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{m.displayName || m.userEmail}</div>
                  <div className="text-[11px] font-mono text-slate-400">{m.userEmail}</div>
                </div>
                <span className="text-xs font-semibold capitalize text-emerald-700">{m.role.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
        </form>

        <form onSubmit={handleCreateTenantBusiness} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-700" />
            Launch Additional Hybrid Tenant Business
          </h2>
          <p className="text-slate-500">
            Create an isolated tenant store for another branch or industry (e.g. Restaurant, Cafe, Boutique, Mobile Shop) using the same platform engine.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Business Name *"
              value={newBizName}
              onChange={(e) => {
                setNewBizName(e.target.value);
                setNewBizSlug(slugify(e.target.value));
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="URL Slug *"
              value={newBizSlug}
              onChange={(e) => setNewBizSlug(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              required
              placeholder="City *"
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
          <button type="submit" disabled={creatingBiz} className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg">
            {creatingBiz ? 'Creating Tenant...' : 'Create Tenant Business'}
          </button>
        </form>
      </div>

      {/* Customer Reviews Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveReview} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" />
            Add Verified Customer Review
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Customer Name *"
              value={revName}
              onChange={(e) => setRevName(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <select
              value={revRating}
              onChange={(e) => setRevRating(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r} Stars
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            required
            placeholder="Customer testimonial comment *"
            value={revComment}
            onChange={(e) => setRevComment(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <button type="submit" disabled={savingRev} className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg">
            {savingRev ? 'Publishing...' : 'Publish Review'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Published & Draft Reviews</h2>
          <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
            {dataset.reviews.map((rev) => (
              <div key={rev.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">
                    {rev.reviewerName} · {rev.rating}/5
                  </div>
                  <p className="text-slate-600">{rev.comment}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleReview(rev.id, rev.isPublished)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold shrink-0 ${
                    rev.isPublished ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {rev.isPublished ? 'Published' : 'Hidden'}
                </button>
              </div>
            ))}
            {dataset.reviews.length === 0 && (
              <p className="text-slate-500 py-4 text-center">No customer reviews stored yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
          Security & Operations Audit Logs
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Timestamp</th>
              <th className="py-2.5 px-4 font-semibold">Actor</th>
              <th className="py-2.5 px-4 font-semibold">Action</th>
              <th className="py-2.5 px-4 font-semibold">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataset.auditLogs.slice(0, 30).map((log) => (
              <tr key={log.id}>
                <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                  {formatKarachiDateTime(log.createdAt)}
                </td>
                <td className="py-2.5 px-4 font-mono text-slate-700">{log.actorEmail}</td>
                <td className="py-2.5 px-4 font-mono text-emerald-700">{log.action}</td>
                <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
              </tr>
            ))}
            {dataset.auditLogs.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
