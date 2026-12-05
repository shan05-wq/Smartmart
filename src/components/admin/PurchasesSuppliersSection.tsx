import React, { useMemo, useState } from 'react';
import { Edit2, Printer, Search } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  createSupplier,
  recordSupplierPayment,
  recordSupplierPurchase,
  updateSupplier,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, Supplier } from '../../types/domain';
import { roundPKR } from '../../utils/calculations';
import { formatKarachiDateTime, formatPKR, getKarachiDateISO } from '../../utils/formatters';
import { supplierFormSchema } from '../../utils/validation';

interface PurchasesSuppliersSectionProps {
  mode: 'purchases' | 'suppliers';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const PurchasesSuppliersSection: React.FC<PurchasesSuppliersSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();
  const todayISO = getKarachiDateISO();

  // Supplier create / edit
  const [editingSupId, setEditingSupId] = useState<string | null>(null);
  const [supName, setSupName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState(business.city || 'Lahore');
  const [nextDueDate, setNextDueDate] = useState('');
  const [savingSup, setSavingSup] = useState(false);
  const [supSearch, setSupSearch] = useState('');

  // Purchase bill
  const firstProd = dataset.products[0];
  const [purSupId, setPurSupId] = useState(dataset.suppliers[0]?.id || '');
  const [purProdId, setPurProdId] = useState(firstProd?.id || '');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [purQty, setPurQty] = useState('10');
  const [purCost, setPurCost] = useState(
    String((firstProd && dataset.productCosts[firstProd.id]?.purchaseCost) ?? 100),
  );
  const [purPaid, setPurPaid] = useState('0');
  const [purMode, setPurMode] = useState<'cash' | 'bank_transfer' | 'credit' | 'cheque'>('credit');
  const [upfrontChannel, setUpfrontChannel] = useState<'cash' | 'bank'>('cash');
  const [purDueDate, setPurDueDate] = useState('');
  const [savingPur, setSavingPur] = useState(false);

  // Supplier payment
  const [paySupId, setPaySupId] = useState(dataset.suppliers[0]?.id || '');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'cash' | 'bank' | 'easypaisa' | 'jazzcash'>('cash');
  const [chequeNo, setChequeNo] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [statementSupplierId, setStatementSupplierId] = useState('');

  const billTotal = roundPKR((Number(purQty) || 0) * (Number(purCost) || 0));
  const paidNum = roundPKR(Number(purPaid) || 0);
  const billBalance = Math.max(0, roundPKR(billTotal - paidNum));

  const startEditSupplier = (s: Supplier) => {
    setEditingSupId(s.id);
    setSupName(s.name);
    setContactPerson(s.contactPerson || '');
    setPhone(s.phone);
    setCity(s.city || business.city || 'Lahore');
    setNextDueDate(s.nextDueDate || '');
  };

  const resetSupplierForm = () => {
    setEditingSupId(null);
    setSupName('');
    setContactPerson('');
    setPhone('');
    setNextDueDate('');
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = supplierFormSchema.safeParse({
      name: supName,
      contactPerson,
      phone,
      city,
      nextDueDate,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check supplier fields.', 'error');
      return;
    }
    setSavingSup(true);
    try {
      if (editingSupId) {
        await updateSupplier(business.id, editingSupId, parsed.data);
        notify('Supplier updated.', 'success');
      } else {
        await createSupplier(business.id, parsed.data);
        notify('Supplier added.', 'success');
      }
      resetSupplierForm();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save supplier.', 'error');
    } finally {
      setSavingSup(false);
    }
  };

  const handleProductChange = (prodId: string) => {
    setPurProdId(prodId);
    const knownCost = dataset.productCosts[prodId]?.purchaseCost;
    if (knownCost !== undefined) {
      setPurCost(String(knownCost));
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const supplierId = purSupId || dataset.suppliers[0]?.id;
    const productId = purProdId || dataset.products[0]?.id;
    const qty = Number(purQty) || 0;
    const cost = Number(purCost) || 0;
    const paid = Number(purPaid) || 0;
    if (!supplierId || !productId || !invoiceRef.trim() || qty <= 0) {
      notify('Select supplier, product, positive quantity, and enter bill number.', 'error');
      return;
    }
    if (paid - billTotal > 0.01) {
      notify(`Paid amount (${formatPKR(paid)}) cannot exceed bill total (${formatPKR(billTotal)}).`, 'error');
      return;
    }
    setSavingPur(true);
    try {
      await recordSupplierPurchase({
        businessId: business.id,
        supplierId,
        invoiceRef: invoiceRef.trim(),
        productId,
        quantity: qty,
        unitCost: cost,
        paidAmount: paid,
        paymentMode: purMode,
        upfrontChannel,
        dueDate: purDueDate || undefined,
      });
      setInvoiceRef('');
      setPurPaid('0');
      notify('Purchase recorded, supplier ledger & stock updated.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Purchase failed.', 'error');
    } finally {
      setSavingPur(false);
    }
  };

  const selectedPaySupplier = dataset.suppliers.find(
    (s) => s.id === (paySupId || dataset.suppliers[0]?.id),
  );
  const payNum = Number(payAmount) || 0;
  const isOverPay = Boolean(
    selectedPaySupplier && payNum > 0 && payNum - selectedPaySupplier.outstandingPayable > 0.01,
  );

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const supplierId = paySupId || dataset.suppliers[0]?.id;
    if (!supplierId || payNum <= 0) {
      notify('Select supplier and enter payment amount > 0.', 'error');
      return;
    }
    if (isOverPay && selectedPaySupplier) {
      notify(
        `Payment exceeds supplier payable (${formatPKR(selectedPaySupplier.outstandingPayable)}).`,
        'error',
      );
      return;
    }
    setSavingPay(true);
    try {
      await recordSupplierPayment({
        businessId: business.id,
        supplierId,
        amount: payNum,
        paymentMode: payMode,
        chequeNumber: chequeNo.trim() || undefined,
        notes: payNotes.trim() || undefined,
      });
      setPayAmount('');
      setChequeNo('');
      setPayNotes('');
      notify('Supplier payment recorded & cashbook updated.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setSavingPay(false);
    }
  };

  const filteredSuppliers = useMemo(() => {
    const q = supSearch.trim().toLowerCase();
    if (!q) return dataset.suppliers;
    return dataset.suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q),
    );
  }, [dataset.suppliers, supSearch]);

  if (mode === 'purchases') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Stock Purchases</h1>
        <form onSubmit={handleRecordPurchase} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Record Supplier Purchase Bill</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Supplier *</label>
              <select
                value={purSupId || dataset.suppliers[0]?.id || ''}
                onChange={(e) => setPurSupId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Product *</label>
              <select
                value={purProdId || dataset.products[0]?.id || ''}
                onChange={(e) => handleProductChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Bill / Invoice Ref *</label>
              <input
                type="text"
                required
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                placeholder="BILL-8821"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={purQty}
                onChange={(e) => setPurQty(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit Cost (PKR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={purCost}
                onChange={(e) => setPurCost(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Paid Now (PKR)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={purPaid}
                onChange={(e) => setPurPaid(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Payment Mode</label>
              <select
                value={purMode}
                onChange={(e) => {
                  const next = e.target.value as typeof purMode;
                  setPurMode(next);
                  if ((next === 'cash' || next === 'bank_transfer') && Number(purPaid) === 0) {
                    setPurPaid(String(billTotal));
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="credit">Credit (Payable)</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={purDueDate}
                onChange={(e) => setPurDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            {paidNum > 0 && purMode === 'credit' && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Upfront Payment Channel</label>
                <select
                  value={upfrontChannel}
                  onChange={(e) => setUpfrontChannel(e.target.value as 'cash' | 'bank')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="cash">Cash Drawer</option>
                  <option value="bank">Bank Account</option>
                </select>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs text-slate-600 font-mono">
              <span>Bill Total: {formatPKR(billTotal)}</span>
              <span className="text-orange-700 font-semibold">Added Payable: {formatPKR(billBalance)}</span>
            </div>
            <button
              type="submit"
              disabled={savingPur || dataset.suppliers.length === 0 || dataset.products.length === 0}
              className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
            >
              {savingPur ? 'Recording...' : 'Save Purchase & Update Stock'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Bill #</th>
                <th className="py-3 px-4 font-semibold">Supplier</th>
                <th className="py-3 px-4 font-semibold">Mode</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.purchases.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 text-slate-500">{formatKarachiDateTime(p.createdAt)}</td>
                  <td className="py-2.5 px-4 font-mono font-semibold">{p.invoiceRef}</td>
                  <td className="py-2.5 px-4">{p.supplierName}</td>
                  <td className="py-2.5 px-4 capitalize">{p.paymentMode.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatPKR(p.totalAmount)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatPKR(p.paidAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const statementEntries = statementSupplierId
    ? dataset.supplierLedger.filter((e) => e.supplierId === statementSupplierId)
    : dataset.supplierLedger;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Suppliers & Payables</h1>
        {editingSupId && (
          <button
            type="button"
            onClick={resetSupplierForm}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveSupplier} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            {editingSupId ? 'Edit Supplier' : 'Add New Supplier'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Company / Supplier Name *"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Contact Person"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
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
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
            />
          </div>
          <button
            type="submit"
            disabled={savingSup}
            className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg"
          >
            {savingSup ? 'Saving...' : editingSupId ? 'Update Supplier' : 'Create Supplier'}
          </button>
        </form>

        <form onSubmit={handleRecordPayment} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Record Supplier Payment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={paySupId || dataset.suppliers[0]?.id || ''}
              onChange={(e) => setPaySupId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white sm:col-span-2"
            >
              {dataset.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — Payable: {formatPKR(s.outstandingPayable)}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              placeholder="Amount (PKR)"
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
              placeholder="Cheque # (optional)"
              value={chequeNo}
              onChange={(e) => setChequeNo(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              placeholder="Payment notes"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          {isOverPay && selectedPaySupplier && (
            <p className="text-rose-700 font-medium">
              Amount exceeds outstanding payable ({formatPKR(selectedPaySupplier.outstandingPayable)}).
            </p>
          )}
          <button
            type="submit"
            disabled={savingPay || dataset.suppliers.length === 0 || isOverPay}
            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {savingPay ? 'Processing...' : 'Record Payment'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={supSearch}
              onChange={(e) => setSupSearch(e.target.value)}
              placeholder="Search suppliers by name, phone, or city..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">Supplier</th>
              <th className="py-3 px-4 font-semibold">Phone</th>
              <th className="py-3 px-4 font-semibold">Due Date</th>
              <th className="py-3 px-4 font-semibold text-right">Purchases</th>
              <th className="py-3 px-4 font-semibold text-right">Paid</th>
              <th className="py-3 px-4 font-semibold text-right">Payable Balance</th>
              <th className="py-3 px-4 font-semibold text-right">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSuppliers.map((s) => {
              const dueSoon = s.nextDueDate && s.nextDueDate <= todayISO && s.outstandingPayable > 0;
              return (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{s.name}</td>
                  <td className="py-3 px-4 font-mono">{s.phone}</td>
                  <td className={`py-3 px-4 font-mono ${dueSoon ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                    {s.nextDueDate || '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(s.totalPurchases)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(s.totalPaid)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-orange-700">
                    {formatPKR(s.outstandingPayable)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => startEditSupplier(s)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-100"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Supplier Ledger Statement</h2>
          <div className="flex items-center gap-2">
            <select
              value={statementSupplierId}
              onChange={(e) => setStatementSupplierId(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Suppliers</option>
              {dataset.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Statement
            </button>
          </div>
        </div>
        <div id="printable-receipt" className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Supplier</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 px-3 text-right">Balance After</th>
                <th className="py-2 px-3">Notes / Cheque</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statementEntries.map((e) => (
                <tr key={e.id}>
                  <td className="py-2 px-3 text-slate-500">{formatKarachiDateTime(e.createdAt)}</td>
                  <td className="py-2 px-3 font-medium">{e.supplierName}</td>
                  <td className="py-2 px-3 capitalize">{e.type}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatPKR(e.amount)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{formatPKR(e.balanceAfter)}</td>
                  <td className="py-2 px-3 text-slate-600">
                    {e.notes} {e.chequeNumber ? `(Cheque: ${e.chequeNumber})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
