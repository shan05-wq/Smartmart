import React, { useMemo, useState } from 'react';
import { Edit2, MessageCircle, Printer, Search } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  createCustomer,
  recordCustomerKhataPayment,
  updateCustomer,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, Customer } from '../../types/domain';
import { formatKarachiDateTime, formatPKR, normalizePakistaniPhone } from '../../utils/formatters';
import { customerFormSchema } from '../../utils/validation';

interface CustomersKhataSectionProps {
  mode: 'customers' | 'khata';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const CustomersKhataSection: React.FC<CustomersKhataSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();
  const [editingCustId, setEditingCustId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState(business.city || 'Lahore');
  const [savingCust, setSavingCust] = useState(false);

  const [payCustomerId, setPayCustomerId] = useState(dataset.customers[0]?.id || '');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'cash' | 'bank' | 'easypaisa' | 'jazzcash'>('cash');
  const [payNotes, setPayNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [filterCustomerId, setFilterCustomerId] = useState('');
  const [custSearch, setCustSearch] = useState('');

  const startEditCustomer = (c: Customer) => {
    setEditingCustId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address || '');
    setCity(c.city || business.city || 'Lahore');
  };

  const resetCustomerForm = () => {
    setEditingCustId(null);
    setName('');
    setPhone('');
    setAddress('');
    setCity(business.city || 'Lahore');
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerFormSchema.safeParse({ name, phone, address, city });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check customer fields.', 'error');
      return;
    }
    setSavingCust(true);
    try {
      if (editingCustId) {
        await updateCustomer(business.id, editingCustId, parsed.data);
        notify('Customer updated.', 'success');
      } else {
        await createCustomer(business.id, parsed.data);
        notify('Customer added.', 'success');
      }
      resetCustomerForm();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save customer.', 'error');
    } finally {
      setSavingCust(false);
    }
  };

  const selectedPayCust = dataset.customers.find(
    (c) => c.id === (payCustomerId || dataset.customers[0]?.id),
  );
  const payNum = Number(payAmount) || 0;
  const isOverPay = Boolean(
    selectedPayCust && payNum > 0 && payNum - selectedPayCust.outstandingBalance > 0.01,
  );

  const handleKhataPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const custId = payCustomerId || dataset.customers[0]?.id;
    if (!custId || payNum <= 0) {
      notify('Select customer and enter a valid payment amount.', 'error');
      return;
    }
    if (isOverPay && selectedPayCust) {
      notify(
        `Collection exceeds outstanding Khata balance (${formatPKR(selectedPayCust.outstandingBalance)}).`,
        'error',
      );
      return;
    }
    setSavingPay(true);
    try {
      await recordCustomerKhataPayment({
        businessId: business.id,
        customerId: custId,
        amount: payNum,
        paymentMode: payMode,
        notes: payNotes.trim() || undefined,
      });
      setPayAmount('');
      setPayNotes('');
      notify('Khata payment recorded & cashbook updated.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setSavingPay(false);
    }
  };

  const totalReceivable = dataset.customers.reduce(
    (acc, c) => acc + Math.max(0, c.outstandingBalance),
    0,
  );

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    if (!q) return dataset.customers;
    return dataset.customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q),
    );
  }, [dataset.customers, custSearch]);

  const ledgerRows = filterCustomerId
    ? dataset.customerLedger.filter((l) => l.customerId === filterCustomerId)
    : dataset.customerLedger;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === 'khata' ? 'Customer Khata (Credit Ledger)' : 'Customers Directory'}
          </h1>
          <p className="text-xs text-slate-500">
            Outstanding Balance = Total Credit Sales - Total Payments Received · Total Receivable:{' '}
            <span className="font-mono font-bold text-orange-700">{formatPKR(totalReceivable)}</span>
          </p>
        </div>
        {editingCustId && (
          <button
            type="button"
            onClick={resetCustomerForm}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveCustomer} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            {editingCustId ? 'Edit Customer' : 'Add Customer'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Customer Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="tel"
              required
              placeholder="Mobile (03XX-XXXXXXX) *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingCust}
            className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg"
          >
            {savingCust ? 'Saving...' : editingCustId ? 'Update Customer' : 'Save Customer'}
          </button>
        </form>

        <form onSubmit={handleKhataPayment} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Collect Khata Payment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={payCustomerId || dataset.customers[0]?.id || ''}
              onChange={(e) => setPayCustomerId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white sm:col-span-2"
            >
              {dataset.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone}) — Balance: {formatPKR(c.outstandingBalance)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="0.01"
              required
              placeholder="Payment Amount (PKR)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value as typeof payMode)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="cash">Cash</option>
              <option value="bank">Bank Transfer</option>
              <option value="easypaisa">Easypaisa</option>
              <option value="jazzcash">JazzCash</option>
            </select>
            <input
              type="text"
              placeholder="Receipt / Notes"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
            />
          </div>
          {isOverPay && selectedPayCust && (
            <p className="text-rose-700 font-medium">
              Amount exceeds outstanding Khata balance ({formatPKR(selectedPayCust.outstandingBalance)}).
            </p>
          )}
          <button
            type="submit"
            disabled={savingPay || dataset.customers.length === 0 || isOverPay}
            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {savingPay ? 'Recording...' : 'Record Payment Collection'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={custSearch}
              onChange={(e) => setCustSearch(e.target.value)}
              placeholder="Search customers by name, phone, or city..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">Customer</th>
              <th className="py-3 px-4 font-semibold">Mobile</th>
              <th className="py-3 px-4 font-semibold text-right">Purchases</th>
              <th className="py-3 px-4 font-semibold text-right">Paid</th>
              <th className="py-3 px-4 font-semibold text-right">Khata Balance</th>
              <th className="py-3 px-4 font-semibold text-right">Loyalty Pts</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCustomers.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                <td className="py-3 px-4 font-mono">{c.phone}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(c.totalPurchases)}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(c.totalPaid)}</td>
                <td className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${c.outstandingBalance > 0 ? 'text-orange-700' : 'text-emerald-700'}`}>
                  {formatPKR(c.outstandingBalance)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{c.loyaltyPoints}</td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => startEditCustomer(c)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-100"
                  >
                    <Edit2 className="w-3 h-3" />
                    Edit
                  </button>
                  {c.outstandingBalance > 0 && (
                    <a
                      href={`https://wa.me/${normalizePakistaniPhone(c.phone)}?text=${encodeURIComponent(
                        `Assalam-o-Alaikum ${c.name}, gentle payment reminder from ${business.name}: your outstanding Khata balance is ${formatPKR(c.outstandingBalance)}. JazakAllah.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-300 text-emerald-800 bg-emerald-50 rounded hover:bg-emerald-100"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Remind
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Printable Customer Ledger Statement</h2>
          <div className="flex items-center gap-2">
            <select
              value={filterCustomerId}
              onChange={(e) => setFilterCustomerId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Customers</option>
              {dataset.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Ledger
            </button>
          </div>
        </div>
        <div id="printable-receipt" className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Customer</th>
                <th className="py-2 px-3">Entry Type</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 px-3 text-right">Balance After</th>
                <th className="py-2 px-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgerRows.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2 px-3 text-slate-500">{formatKarachiDateTime(entry.createdAt)}</td>
                  <td className="py-2 px-3 font-medium">{entry.customerName}</td>
                  <td className="py-2 px-3 capitalize">{entry.type.replace('_', ' ')}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatPKR(entry.amount)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                    {formatPKR(entry.balanceAfter)}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{entry.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
