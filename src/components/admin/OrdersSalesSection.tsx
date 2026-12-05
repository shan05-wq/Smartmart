import React, { useState } from 'react';
import { CheckCircle2, Eye, Printer, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  fulfillOnlineOrderAsSale,
  reversePosSale,
  updateOnlineOrderStatus,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, Invoice, OrderStatus } from '../../types/domain';
import { formatKarachiDateTime, formatPKR } from '../../utils/formatters';
import { InvoiceModal } from '../shared/InvoiceModal';

interface OrdersSalesSectionProps {
  mode: 'orders' | 'sales' | 'invoices';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

export const OrdersSalesSection: React.FC<OrdersSalesSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { isSuperAdmin, getMembershipForBusiness } = useAuth();
  const { notify } = useStore();
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [confirmReverseId, setConfirmReverseId] = useState<string | null>(null);

  const mem = getMembershipForBusiness(business.id);
  const canReverseSales = Boolean(isSuperAdmin || mem?.role === 'owner' || mem?.role === 'manager');

  const handleStatusChange = async (
    orderNumber: string,
    status: OrderStatus,
    paymentStatus: 'unpaid' | 'pending_verification' | 'paid',
  ) => {
    setUpdatingId(orderNumber);
    try {
      await updateOnlineOrderStatus(business.id, orderNumber, status, paymentStatus);
      notify(`Order ${orderNumber} updated.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update order.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleFulfillOrder = async (orderNumber: string) => {
    setFulfillingId(orderNumber);
    try {
      const res = await fulfillOnlineOrderAsSale({
        businessId: business.id,
        orderNumber,
      });
      notify(`Order ${orderNumber} converted to invoice ${res.invoiceNumber} & stock deducted.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to convert order into sale.', 'error');
    } finally {
      setFulfillingId(null);
    }
  };

  const handleReverseSale = async (saleId: string, invoiceNumber: string) => {
    setReversingId(saleId);
    try {
      await reversePosSale({
        businessId: business.id,
        saleId,
        reason: 'Admin reversal',
      });
      setConfirmReverseId(null);
      notify(`Invoice ${invoiceNumber} reversed and stock/cashbook adjusted.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reverse sale.', 'error');
    } finally {
      setReversingId(null);
    }
  };

  if (mode === 'orders') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Online Storefront Orders</h1>
          <p className="text-xs text-slate-500">
            Verify manual Easypaisa/JazzCash/Bank payments, update status, and convert confirmed orders into stock-deducted sales
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          {dataset.orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No online orders placed yet. Orders from the customer storefront appear here immediately.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Order #</th>
                  <th className="py-3 px-4 font-semibold">Customer & Address</th>
                  <th className="py-3 px-4 font-semibold">Payment</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Payment Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Invoice / Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.orders.map((order) => {
                  const alreadyConverted = Boolean(order.notes?.includes('[Converted Sale:'));
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {order.orderNumber}
                        <div className="text-[11px] font-sans font-normal text-slate-400">
                          {formatKarachiDateTime(order.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{order.customerName}</div>
                        <div className="text-slate-500 font-mono">{order.customerPhone}</div>
                        <div className="text-slate-500">
                          {order.deliveryAddress}, {order.area ? `${order.area}, ` : ''}
                          {order.city}
                        </div>
                      </td>
                      <td className="py-3 px-4 capitalize">{order.paymentMethod.replace('_', ' ')}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatPKR(order.totalAmount)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={updatingId === order.orderNumber || order.status === 'cancelled'}
                          value={order.status}
                          onChange={(e) =>
                            void handleStatusChange(
                              order.orderNumber,
                              e.target.value as OrderStatus,
                              order.paymentStatus,
                            )
                          }
                          className="px-2 py-1 border border-slate-300 rounded bg-white disabled:opacity-60"
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="packed">Packed</option>
                          <option value="dispatched">Dispatched</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={updatingId === order.orderNumber || order.status === 'cancelled'}
                          value={order.paymentStatus}
                          onChange={(e) =>
                            void handleStatusChange(
                              order.orderNumber,
                              order.status,
                              e.target.value as 'unpaid' | 'pending_verification' | 'paid',
                            )
                          }
                          className="px-2 py-1 border border-slate-300 rounded bg-white disabled:opacity-60"
                        >
                          <option value="unpaid">Unpaid</option>
                          <option value="pending_verification">Pending Verification</option>
                          <option value="paid">Paid (Verified)</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {alreadyConverted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Invoiced
                          </span>
                        ) : order.status !== 'cancelled' ? (
                          <button
                            type="button"
                            disabled={fulfillingId === order.orderNumber}
                            onClick={() => void handleFulfillOrder(order.orderNumber)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800 disabled:opacity-50"
                          >
                            {fulfillingId === order.orderNumber
                              ? 'Processing...'
                              : 'Complete Sale & Deduct Stock'}
                          </button>
                        ) : (
                          <span className="text-slate-400">Cancelled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'sales') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Completed Sales</h1>
          <p className="text-xs text-slate-500">All POS transactions separated by payment channel</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          {dataset.sales.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No sales recorded yet.</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Invoice #</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Cash</th>
                  <th className="py-3 px-4 font-semibold text-right">Bank/Wallet</th>
                  <th className="py-3 px-4 font-semibold text-right">Credit</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.sales.map((s) => {
                  const inv = dataset.invoices.find((i) => i.saleId === s.id);
                  const isReversed = s.status === 'reversed';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {s.invoiceNumber}
                        <div className="text-[11px] font-sans font-normal text-slate-400">
                          {formatKarachiDateTime(s.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">{s.customerName || 'Walk-in'}</td>
                      <td className="py-3 px-4 capitalize">{s.paymentMethod.replace('_', ' ')}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-semibold capitalize ${
                            isReversed
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(s.paidCash)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPKR(s.paidBank + s.paidWallet)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-orange-700">
                        {formatPKR(s.creditAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                        {formatPKR(s.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {inv && (
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                        )}
                        {canReverseSales && !isReversed && (
                          confirmReverseId === s.id ? (
                            <>
                              <button
                                type="button"
                                disabled={reversingId === s.id}
                                onClick={() => void handleReverseSale(s.id, s.invoiceNumber)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-700 text-white rounded font-semibold hover:bg-rose-800 disabled:opacity-50"
                              >
                                {reversingId === s.id ? 'Reversing...' : 'Confirm Reverse'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmReverseId(null)}
                                className="inline-flex items-center px-2 py-1 border border-slate-300 rounded hover:bg-slate-100"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmReverseId(s.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-rose-200 text-rose-700 rounded hover:bg-rose-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reverse
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <InvoiceModal invoice={selectedInvoice} business={business} onClose={() => setSelectedInvoice(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Invoices & Receipts</h1>
        <p className="text-xs text-slate-500">Printable and PDF-ready invoice archive</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {dataset.invoices.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No invoices generated yet.</div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Invoice #</th>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Paid</th>
                <th className="py-3 px-4 font-semibold text-right">Balance</th>
                <th className="py-3 px-4 font-semibold text-right">Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{inv.invoiceNumber}</td>
                  <td className="py-3 px-4 text-slate-500">{formatKarachiDateTime(inv.createdAt)}</td>
                  <td className="py-3 px-4">{inv.customerName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {formatPKR(inv.totalAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatPKR(inv.amountPaid)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-orange-700">
                    {formatPKR(inv.remainingBalance)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print / PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <InvoiceModal invoice={selectedInvoice} business={business} onClose={() => setSelectedInvoice(null)} />
    </div>
  );
};
