import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import {
  createInstallmentPlan,
  recordInstallmentPayment,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, InstallmentPayment } from '../../types/domain';
import { calculateInstallmentCreation } from '../../utils/calculations';
import { formatPKR, getKarachiDateISO } from '../../utils/formatters';

interface InstallmentsSectionProps {
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const InstallmentsSection: React.FC<InstallmentsSectionProps> = ({
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();
  const todayISO = getKarachiDateISO();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [totalAmount, setTotalAmount] = useState('50000');
  const [advancePaid, setAdvancePaid] = useState('10000');
  const [totalInstallments, setTotalInstallments] = useState('6');
  const [nextDueDate, setNextDueDate] = useState(todayISO);
  const [savingPlan, setSavingPlan] = useState(false);

  const [selectedPlanId, setSelectedPlanId] = useState(dataset.installments[0]?.id || '');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<InstallmentPayment['paymentMode']>('cash');
  const [newDueDate, setNewDueDate] = useState(todayISO);
  const [savingPay, setSavingPay] = useState(false);

  const planPreview = useMemo(() => {
    try {
      const calc = calculateInstallmentCreation({
        totalAmount: Number(totalAmount) || 0,
        advancePaid: Number(advancePaid) || 0,
        totalInstallments: Number(totalInstallments) || 1,
      });
      return { calc, error: null as string | null };
    } catch (err) {
      return {
        calc: null,
        error: err instanceof Error ? err.message : 'Invalid installment figures.',
      };
    }
  }, [totalAmount, advancePaid, totalInstallments]);

  const selectedPlan = useMemo(
    () => dataset.installments.find((i) => i.id === (selectedPlanId || dataset.installments[0]?.id)),
    [dataset.installments, selectedPlanId],
  );

  const numericPay = Number(payAmount);
  const isOverPay = Boolean(
    selectedPlan &&
      Number.isFinite(numericPay) &&
      numericPay > 0 &&
      numericPay - selectedPlan.remainingAmount > 0.01,
  );
  const isCompletedPlan = Boolean(selectedPlan && selectedPlan.remainingAmount <= 0);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || !itemDesc.trim()) return;
    if (planPreview.error || !planPreview.calc) {
      notify(planPreview.error || 'Check installment amounts.', 'error');
      return;
    }

    setSavingPlan(true);
    try {
      await createInstallmentPlan({
        businessId: business.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        itemDescription: itemDesc.trim(),
        totalAmount: Number(totalAmount) || 0,
        advancePaid: Number(advancePaid) || 0,
        installmentAmount: planPreview.calc.installmentAmount,
        totalInstallments: Number(totalInstallments) || 1,
        nextDueDate,
      });
      setCustomerName('');
      setCustomerPhone('');
      setItemDesc('');
      notify('Installment plan created.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create installment plan.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !Number.isFinite(numericPay) || numericPay <= 0) {
      notify('Select an installment plan and enter payment amount > 0.', 'error');
      return;
    }
    if (isCompletedPlan) {
      notify('This installment contract is already completed.', 'error');
      return;
    }
    if (isOverPay) {
      notify(
        `Payment exceeds remaining balance (${formatPKR(selectedPlan.remainingAmount)}).`,
        'error',
      );
      return;
    }

    setSavingPay(true);
    try {
      await recordInstallmentPayment({
        businessId: business.id,
        installmentId: selectedPlan.id,
        amount: numericPay,
        paymentMode: payMode,
        nextDueDate: newDueDate,
      });
      setPayAmount('');
      notify('Installment payment recorded.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setSavingPay(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Installment Plans (Optional Hybrid Module)</h1>
        <p className="text-xs text-slate-500">
          Remaining Amount = Total Amount - Total Payments Received · Ideal for appliances, mobile shops, or bulk grocery packages
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCreatePlan} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">New Installment Contract</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Customer Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="tel"
              required
              placeholder="Mobile *"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Item / Package Description *"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg sm:col-span-2"
            />
            <div>
              <label className="block text-slate-500 mb-1">Total Amount</label>
              <input
                type="number"
                min="1"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Advance Paid</label>
              <input
                type="number"
                min="0"
                value={advancePaid}
                onChange={(e) => setAdvancePaid(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Months / Installments</label>
              <input
                type="number"
                min="1"
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Next Due Date</label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          {planPreview.error && (
            <p className="text-[11px] font-medium text-rose-700">{planPreview.error}</p>
          )}
          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-slate-600">
              Monthly Installment: {planPreview.calc ? formatPKR(planPreview.calc.installmentAmount) : '—'}
            </span>
            <button
              type="submit"
              disabled={savingPlan || Boolean(planPreview.error)}
              className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg disabled:opacity-50"
            >
              {savingPlan ? 'Creating...' : 'Create Contract'}
            </button>
          </div>
        </form>

        <form onSubmit={handleRecordPayment} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Record Installment Payment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={selectedPlan?.id || ''}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {dataset.installments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.customerName} — {inst.itemDescription} (Rem: {formatPKR(inst.remainingAmount)})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              placeholder="Amount Paid (PKR)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value as InstallmentPayment['paymentMode'])}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="easypaisa">Easypaisa</option>
              <option value="jazzcash">JazzCash</option>
            </select>
            <div className="sm:col-span-2">
              <label className="block text-slate-500 mb-1">Next Due Date</label>
              <input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          {isCompletedPlan && (
            <p className="text-[11px] font-medium text-emerald-700">
              Selected installment contract is already settled.
            </p>
          )}
          {isOverPay && selectedPlan && (
            <p className="text-[11px] font-medium text-rose-700">
              Payment cannot exceed remaining balance of {formatPKR(selectedPlan.remainingAmount)}.
            </p>
          )}
          <button
            type="submit"
            disabled={savingPay || dataset.installments.length === 0 || isOverPay || isCompletedPlan}
            className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {savingPay ? 'Recording...' : 'Post Payment'}
          </button>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">Customer</th>
              <th className="py-3 px-4 font-semibold">Item</th>
              <th className="py-3 px-4 font-semibold text-right">Total</th>
              <th className="py-3 px-4 font-semibold text-right">Paid</th>
              <th className="py-3 px-4 font-semibold text-right">Remaining</th>
              <th className="py-3 px-4 font-semibold">Due Date</th>
              <th className="py-3 px-4 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataset.installments.map((inst) => {
              const isOverdue = inst.remainingAmount > 0 && inst.nextDueDate < todayISO;
              return (
                <tr key={inst.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {inst.customerName}
                    <div className="text-[11px] font-mono text-slate-400">{inst.customerPhone}</div>
                  </td>
                  <td className="py-3 px-4">{inst.itemDescription}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(inst.totalAmount)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(inst.totalPaid)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-orange-700">
                    {formatPKR(inst.remainingAmount)}
                  </td>
                  <td className={`py-3 px-4 font-mono ${isOverdue ? 'text-rose-700 font-semibold' : ''}`}>
                    {inst.nextDueDate}
                  </td>
                  <td className="py-3 px-4 capitalize font-semibold">
                    {isOverdue ? 'Overdue' : inst.status}
                  </td>
                </tr>
              );
            })}
            {dataset.installments.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  No installment plans created yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
