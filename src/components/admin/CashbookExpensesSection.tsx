import React, { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  addCashbookEntry,
  recordDailyClosing,
  recordExpense,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, CashbookEntry, Expense } from '../../types/domain';
import { calculateCashbookDailySummary, calculateDailyClosingVariance } from '../../utils/calculations';
import { formatPKR, getKarachiDateISO } from '../../utils/formatters';
import { cashbookEntrySchema, dailyClosingSchema, expenseFormSchema } from '../../utils/validation';

interface CashbookExpensesSectionProps {
  mode: 'cashbook' | 'expenses';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const CashbookExpensesSection: React.FC<CashbookExpensesSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();
  const todayISO = getKarachiDateISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);

  // Cashbook entry state
  const [cbType, setCbType] = useState<CashbookEntry['type']>('opening');
  const [cbChannel, setCbChannel] = useState<CashbookEntry['channel']>('cash');
  const [cbAmount, setCbAmount] = useState('');
  const [cbDesc, setCbDesc] = useState('');
  const [savingCb, setSavingCb] = useState(false);

  // Daily closing state
  const [actualCounted, setActualCounted] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [savingClose, setSavingClose] = useState(false);

  // Expense state
  const [expCategory, setExpCategory] = useState('Utilities & Electricity');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMode, setExpMode] = useState<Expense['paymentMode']>('cash');
  const [expDate, setExpDate] = useState(todayISO);
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const dayEntries = useMemo(
    () => dataset.cashbookEntries.filter((e) => e.date === selectedDate),
    [dataset.cashbookEntries, selectedDate],
  );

  const summary = useMemo(
    () => calculateCashbookDailySummary(dataset.cashbookEntries, selectedDate),
    [dataset.cashbookEntries, selectedDate],
  );

  const existingClosing = useMemo(
    () => dataset.dailyClosings.find((c) => c.date === selectedDate) ?? null,
    [dataset.dailyClosings, selectedDate],
  );

  const liveVariance = useMemo(() => {
    if (!actualCounted.trim()) return null;
    const num = Number(actualCounted);
    if (!Number.isFinite(num) || num < 0) return null;
    return calculateDailyClosingVariance(summary.expectedClosingCash, num);
  }, [actualCounted, summary.expectedClosingCash]);

  const handleAddCashbook = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveChannel: CashbookEntry['channel'] = cbType === 'opening' ? 'cash' : cbChannel;
    const parsed = cashbookEntrySchema.safeParse({
      date: selectedDate,
      type: cbType,
      channel: effectiveChannel,
      amount: cbAmount,
      description: cbDesc,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check cashbook entry fields.', 'error');
      return;
    }
    const direction: 'in' | 'out' =
      cbType === 'opening' || cbType === 'other_in' || cbType === 'cash_sale' || cbType === 'customer_collection'
        ? 'in'
        : 'out';
    setSavingCb(true);
    try {
      await addCashbookEntry({
        businessId: business.id,
        date: parsed.data.date,
        type: parsed.data.type,
        direction,
        channel: parsed.data.channel,
        amount: parsed.data.amount,
        description: parsed.data.description,
      });
      setCbAmount('');
      setCbDesc('');
      notify('Cashbook entry added.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save entry.', 'error');
    } finally {
      setSavingCb(false);
    }
  };

  const handleDailyClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = dailyClosingSchema.safeParse({
      date: selectedDate,
      actualCountedCash: actualCounted,
      notes: closingNotes,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Enter a valid counted cash amount.', 'error');
      return;
    }
    setSavingClose(true);
    try {
      await recordDailyClosing({
        businessId: business.id,
        date: selectedDate,
        openingCash: summary.openingCash,
        totalCashIn: summary.totalCashIn,
        totalCashOut: summary.totalCashOut,
        expectedClosingCash: summary.expectedClosingCash,
        actualCountedCash: parsed.data.actualCountedCash,
        notes: parsed.data.notes || undefined,
      });
      setActualCounted('');
      setClosingNotes('');
      notify('Daily closing submitted.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Closing failed.', 'error');
    } finally {
      setSavingClose(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = expenseFormSchema.safeParse({
      category: expCategory,
      title: expTitle,
      amount: expAmount,
      paymentMode: expMode,
      date: expDate,
      notes: expNotes,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check expense fields.', 'error');
      return;
    }
    setSavingExp(true);
    try {
      await recordExpense({ businessId: business.id, ...parsed.data });
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
      notify('Expense recorded & deducted from cashbook.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save expense.', 'error');
    } finally {
      setSavingExp(false);
    }
  };

  if (mode === 'expenses') {
    const totalExpenses = dataset.expenses.reduce((a, e) => a + e.amount, 0);
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Operating Expenses</h1>
            <p className="text-xs text-slate-500">
              All recorded expenses automatically update your Daily Cashbook · Total:{' '}
              <span className="font-mono font-bold text-slate-900">{formatPKR(totalExpenses)}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleAddExpense} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Category</label>
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option>Utilities & Electricity</option>
              <option>Store Rent</option>
              <option>Delivery Fuel & Rider</option>
              <option>Packaging & Bags</option>
              <option>Staff Tea & Welfare</option>
              <option>Maintenance</option>
              <option>Other Expense</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="LESCO Electricity Bill"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Amount (PKR) *</label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Paid From</label>
            <select
              value={expMode}
              onChange={(e) => setExpMode(e.target.value as Expense['paymentMode'])}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="cash">Cash Drawer</option>
              <option value="bank_transfer">Bank Account</option>
              <option value="easypaisa">Easypaisa</option>
              <option value="jazzcash">JazzCash</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Date</label>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="lg:col-span-4">
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Optional notes or bill reference"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingExp}
            className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800"
          >
            {savingExp ? 'Saving...' : 'Record Expense'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Title</th>
                <th className="py-3 px-4 font-semibold">Channel</th>
                <th className="py-3 px-4 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{ex.date}</td>
                  <td className="py-2.5 px-4">{ex.category}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{ex.title}</td>
                  <td className="py-2.5 px-4 capitalize">{ex.paymentMode.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-rose-700">
                    {formatPKR(ex.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily Cashbook & Closing</h1>
          <p className="text-xs text-slate-500">
            Expected Closing Cash = Opening Cash + Total Cash In - Total Cash Out (Credit sales excluded)
          </p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
        />
      </div>

      {/* Separate Cash vs Bank vs Wallets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Expected Closing Cash</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatPKR(summary.expectedClosingCash)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Open: {formatPKR(summary.openingCash)} · In: {formatPKR(summary.totalCashIn)} · Out:{' '}
            {formatPKR(summary.totalCashOut)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Bank Account Net</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPKR(summary.bankNet)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Easypaisa Net</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPKR(summary.easypaisaNet)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">JazzCash Net</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatPKR(summary.jazzcashNet)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAddCashbook} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Add Cashbook Entry ({selectedDate})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={cbType}
              onChange={(e) => {
                const nextType = e.target.value as CashbookEntry['type'];
                setCbType(nextType);
                if (nextType === 'opening') setCbChannel('cash');
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="opening">Opening Cash (+)</option>
              <option value="other_in">Other Cash Received (+)</option>
              <option value="refund">Customer Refund (-)</option>
              <option value="other_out">Other Cash Paid (-)</option>
            </select>
            <select
              value={cbType === 'opening' ? 'cash' : cbChannel}
              disabled={cbType === 'opening'}
              onChange={(e) => setCbChannel(e.target.value as CashbookEntry['channel'])}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              <option value="cash">Cash Drawer</option>
              <option value="bank">Bank</option>
              <option value="easypaisa">Easypaisa</option>
              <option value="jazzcash">JazzCash</option>
            </select>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              placeholder="Amount (PKR)"
              value={cbAmount}
              onChange={(e) => setCbAmount(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              required
              placeholder="Description"
              value={cbDesc}
              onChange={(e) => setCbDesc(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button type="submit" disabled={savingCb} className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg">
            {savingCb ? 'Saving...' : 'Post Cashbook Entry'}
          </button>
        </form>

        {existingClosing ? (
          <div className="bg-white border border-emerald-200 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4" />
              Closed for {selectedDate}
            </div>
            <div className="grid grid-cols-2 gap-3 p-3 bg-emerald-50/70 rounded-lg font-mono">
              <div>
                <div className="text-slate-500">Expected</div>
                <div className="font-bold text-slate-900">{formatPKR(existingClosing.expectedClosingCash)}</div>
              </div>
              <div>
                <div className="text-slate-500">Counted</div>
                <div className="font-bold text-slate-900">{formatPKR(existingClosing.actualCountedCash)}</div>
              </div>
              <div>
                <div className="text-slate-500">Variance</div>
                <div className="font-bold">{formatPKR(existingClosing.difference)}</div>
              </div>
              <div>
                <div className="text-slate-500">Status</div>
                <div className="font-bold capitalize">{existingClosing.status}</div>
              </div>
            </div>
            {existingClosing.notes && (
              <p className="text-slate-600">Notes: {existingClosing.notes}</p>
            )}
          </div>
        ) : (
          <form onSubmit={handleDailyClosing} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-slate-900">Daily Cash Closing Reconciliation</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 mb-1">Actual Counted Cash (PKR)</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={actualCounted}
                  onChange={(e) => setActualCounted(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Difference Preview</label>
                <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-semibold flex items-center justify-between gap-2">
                  <span>
                    {liveVariance ? formatPKR(liveVariance.difference) : 'Enter counted cash'}
                  </span>
                  {liveVariance && (
                    <span
                      className={`px-2 py-0.5 rounded capitalize text-[11px] ${
                        liveVariance.status === 'balanced'
                          ? 'bg-emerald-100 text-emerald-800'
                          : liveVariance.status === 'surplus'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {liveVariance.status}
                    </span>
                  )}
                </div>
              </div>
              <input
                type="text"
                placeholder="Closing notes (shift handover, shortage reason...)"
                value={closingNotes}
                onChange={(e) => setClosingNotes(e.target.value)}
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <button type="submit" disabled={savingClose} className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg">
              {savingClose ? 'Submitting...' : 'Submit Daily Closing'}
            </button>
          </form>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">Type</th>
              <th className="py-3 px-4 font-semibold">Channel</th>
              <th className="py-3 px-4 font-semibold">Description</th>
              <th className="py-3 px-4 font-semibold text-right">In</th>
              <th className="py-3 px-4 font-semibold text-right">Out</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dayEntries.map((entry) => (
              <tr key={entry.id}>
                <td className="py-2.5 px-4 capitalize">{entry.type.replace('_', ' ')}</td>
                <td className="py-2.5 px-4 capitalize">{entry.channel}</td>
                <td className="py-2.5 px-4">{entry.description}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                  {entry.direction === 'in' ? formatPKR(entry.amount) : '—'}
                </td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700 font-semibold">
                  {entry.direction === 'out' ? formatPKR(entry.amount) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dataset.dailyClosings.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Daily Closing History
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Expected</th>
                <th className="py-2.5 px-4 text-right">Counted</th>
                <th className="py-2.5 px-4 text-right">Difference</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.dailyClosings.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-mono">{c.date}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatPKR(c.expectedClosingCash)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatPKR(c.actualCountedCash)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatPKR(c.difference)}</td>
                  <td className="py-2.5 px-4 capitalize font-semibold">{c.status}</td>
                  <td className="py-2.5 px-4 text-slate-500">{c.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
