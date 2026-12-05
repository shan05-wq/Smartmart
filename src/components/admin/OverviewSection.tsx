import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calendar, Clock } from 'lucide-react';
import type { AdminDataset } from '../../services/firestoreService';
import { calculateProfitAndLoss } from '../../utils/calculations';
import { formatKarachiDateTime, formatPKR, getKarachiDateISO, toJsDate } from '../../utils/formatters';

interface OverviewSectionProps {
  dataset: AdminDataset;
  onNavigateModule: (mod: string) => void;
}

type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export const OverviewSection: React.FC<OverviewSectionProps> = ({ dataset, onNavigateModule }) => {
  const todayISO = getKarachiDateISO();
  const [preset, setPreset] = useState<DatePreset>('today');
  const [customStart, setCustomStart] = useState(todayISO);
  const [customEnd, setCustomEnd] = useState(todayISO);

  const dateRange = useMemo(() => {
    const now = new Date();
    const toISO = (d: Date) => getKarachiDateISO(d);
    if (preset === 'today') return { start: todayISO, end: todayISO };
    if (preset === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const iso = toISO(y);
      return { start: iso, end: iso };
    }
    if (preset === '7d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      return { start: toISO(s), end: todayISO };
    }
    if (preset === '30d') {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      return { start: toISO(s), end: todayISO };
    }
    return { start: customStart || todayISO, end: customEnd || todayISO };
  }, [preset, todayISO, customStart, customEnd]);

  const inRange = (val: unknown, explicitDateStr?: string): boolean => {
    const iso = explicitDateStr || (() => {
      const d = toJsDate(val);
      return d ? getKarachiDateISO(d) : '';
    })();
    if (!iso) return false;
    return iso >= dateRange.start && iso <= dateRange.end;
  };

  const metrics = useMemo(() => {
    const pnl = calculateProfitAndLoss({
      sales: dataset.sales,
      saleItems: dataset.saleItems,
      expenses: dataset.expenses,
      salaryPayments: dataset.salaryPayments,
      startDateISO: dateRange.start,
      endDateISO: dateRange.end,
    });
    const rangeOrders = dataset.orders.filter((o) => inRange(o.createdAt)).length;

    const lowStockProducts = dataset.products.filter((p) => p.stockQty <= p.minStockLevel);

    const soonDate = new Date();
    soonDate.setDate(soonDate.getDate() + 30);
    const soonISO = getKarachiDateISO(soonDate);
    const nearExpiryProducts = dataset.products.filter(
      (p) => p.expiryDate && p.expiryDate <= soonISO,
    );

    const outstandingKhata = dataset.customers.reduce(
      (a, c) => a + Math.max(0, c.outstandingBalance),
      0,
    );
    const supplierPayables = dataset.suppliers.reduce(
      (a, s) => a + Math.max(0, s.outstandingPayable),
      0,
    );

    return {
      totalSales: pnl.totalRevenue,
      cashReceived: pnl.totalCashCollected,
      creditSales: pnl.totalCredit,
      rangeExpenses: pnl.totalExpenses,
      grossProfit: pnl.grossProfit,
      netProfit: pnl.netProfitAfterExpenses,
      rangeOrders,
      totalCustomers: dataset.customers.length,
      lowStockProducts,
      nearExpiryProducts,
      outstandingKhata,
      supplierPayables,
    };
  }, [dataset, dateRange]);

  const chartData = useMemo(() => {
    const map: Record<string, { date: string; sales: number; expenses: number; profit: number }> = {};
    const ensure = (d: string) => {
      if (!map[d]) map[d] = { date: d.slice(5), sales: 0, expenses: 0, profit: 0 };
      return map[d];
    };
    dataset.sales
      .filter((s) => s.status === 'completed' && inRange(s.createdAt))
      .forEach((s) => {
        const dt = toJsDate(s.createdAt);
        if (!dt) return;
        const iso = getKarachiDateISO(dt);
        const row = ensure(iso);
        row.sales += s.totalAmount;
      });
    dataset.expenses
      .filter((e) => inRange(e.createdAt, e.date))
      .forEach((e) => {
        const row = ensure(e.date);
        row.expenses += e.amount;
      });
    Object.values(map).forEach((row) => {
      row.profit = Number((row.sales - row.expenses).toFixed(2));
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val);
  }, [dataset.sales, dataset.expenses, dateRange]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live metrics calculated from Firestore records ({dateRange.start} to {dateRange.end})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <div className="overflow-x-auto no-scrollbar max-w-full">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: 'custom', label: 'Custom' },
                ] as { id: DatePreset; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    preset === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded-md bg-white"
              />
              <span>to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2 py-1 border border-slate-300 rounded-md bg-white"
              />
            </div>
          )}
        </div>
      </div>

      {/* 12 Core Financial & Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {[
          { label: 'Total Sales', value: formatPKR(metrics.totalSales), sub: 'Completed POS invoices' },
          { label: 'Cash & Wallet Received', value: formatPKR(metrics.cashReceived), sub: 'Excludes credit sales' },
          { label: 'Credit Sales (Khata)', value: formatPKR(metrics.creditSales), sub: 'Added to receivables' },
          { label: 'Operating Expenses', value: formatPKR(metrics.rangeExpenses), sub: 'Paid in selected period' },
          { label: 'Gross Profit', value: formatPKR(metrics.grossProfit), sub: 'Sales minus item COGS' },
          { label: 'Estimated Net Profit', value: formatPKR(metrics.netProfit), sub: 'Gross profit minus expenses' },
          { label: 'Online Orders', value: String(metrics.rangeOrders), sub: 'Customer storefront orders' },
          { label: 'Total Customers', value: String(metrics.totalCustomers), sub: 'Registered CRM & Khata' },
          { label: 'Low-Stock Alerts', value: String(metrics.lowStockProducts.length), sub: 'At or below min stock' },
          { label: 'Near-Expiry Items', value: String(metrics.nearExpiryProducts.length), sub: 'Expiring within 30 days' },
          { label: 'Customer Khata Balance', value: formatPKR(metrics.outstandingKhata), sub: 'Total receivable' },
          { label: 'Supplier Payables', value: formatPKR(metrics.supplierPayables), sub: 'Total payable to vendors' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-500 font-medium">{kpi.label}</div>
            <div className="text-xl font-bold text-slate-900 font-mono tabular-nums">{kpi.value}</div>
            <div className="text-[11px] text-slate-400">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Sales, Expenses & Net Cash Flow</h2>
            <span className="text-xs text-slate-500">PKR</span>
          </div>
          {chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500 bg-slate-50 rounded-lg">
              No sales or expense entries recorded in this date range yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="sales" name="Sales" fill="#047857" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#EA580C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name="Net Flow" fill="#0F172A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Stock & Expiry Alerts */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Stock & Expiry Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigateModule('inventory')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage Stock
            </button>
          </div>
          {metrics.lowStockProducts.length === 0 && metrics.nearExpiryProducts.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              All products are above minimum stock levels and within safe expiry dates.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {metrics.lowStockProducts.slice(0, 5).map((p) => (
                <div
                  key={`low_${p.id}`}
                  className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="font-medium text-slate-900 truncate">{p.name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-amber-900 font-semibold shrink-0 ml-2">
                    {p.stockQty} {p.unit}
                  </span>
                </div>
              ))}
              {metrics.nearExpiryProducts.slice(0, 5).map((p) => (
                <div
                  key={`exp_${p.id}`}
                  className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <span className="font-medium text-slate-900 truncate">{p.name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-rose-900 shrink-0 ml-2">
                    Exp: {p.expiryDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Online Orders</h2>
            <button
              type="button"
              onClick={() => onNavigateModule('orders')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View All
            </button>
          </div>
          {dataset.orders.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No customer orders yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {dataset.orders.slice(0, 5).map((o) => (
                <div key={o.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{o.orderNumber}</div>
                    <div className="text-slate-500">
                      {o.customerName} · {o.city} · {o.status}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatPKR(o.totalAmount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent POS Sales</h2>
            <button
              type="button"
              onClick={() => onNavigateModule('sales')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View Sales
            </button>
          </div>
          {dataset.sales.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No POS sales recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {dataset.sales.slice(0, 5).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{s.invoiceNumber}</div>
                    <div className="text-slate-500">
                      {s.customerName || 'Walk-in'} · {formatKarachiDateTime(s.createdAt)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatPKR(s.totalAmount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
