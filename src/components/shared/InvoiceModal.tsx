import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { Business, Invoice } from '../../types/domain';
import { formatKarachiDateTime, formatPKR } from '../../utils/formatters';

interface InvoiceModalProps {
  invoice: Invoice | null;
  business: Business;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ invoice, business, onClose }) => {
  useEffect(() => {
    if (!invoice) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [invoice, onClose]);

  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Invoice Receipt"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900">Invoice Receipt</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-6 text-slate-900 space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            {business.logoUrl && (
              <img
                src={business.logoUrl}
                alt={business.name}
                referrerPolicy="no-referrer"
                className="h-10 mx-auto mb-2 object-contain"
              />
            )}
            <h2 className="text-lg font-bold tracking-tight">{business.name}</h2>
            <p className="text-xs text-slate-600">{business.address || business.city}</p>
            <p className="text-xs text-slate-600">
              {business.phone ? `Tel: ${business.phone}` : ''}
              {business.whatsappNumber ? ` · WhatsApp: ${business.whatsappNumber}` : ''}
            </p>
          </div>

          <div className="flex justify-between text-xs text-slate-600 border-b border-dashed border-slate-300 pb-3">
            <div>
              <div className="font-mono font-semibold text-slate-900">{invoice.invoiceNumber}</div>
              <div>Customer: {invoice.customerName}</div>
              {invoice.customerPhone && <div>Phone: {invoice.customerPhone}</div>}
            </div>
            <div className="text-right">
              <div>{formatKarachiDateTime(invoice.createdAt)}</div>
              <div className="capitalize">Method: {invoice.paymentMethod.replace('_', ' ')}</div>
            </div>
          </div>

          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 text-left font-medium">Item</th>
                <th className="py-1.5 text-right font-medium">Qty</th>
                <th className="py-1.5 text-right font-medium">Rate</th>
                <th className="py-1.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, i) => (
                <tr key={`${item.productId}_${i}`}>
                  <td className="py-2 pr-2 font-medium text-slate-800">{item.name}</td>
                  <td className="py-2 text-right font-mono tabular-nums whitespace-nowrap">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">{item.unitPrice}</td>
                  <td className="py-2 text-right font-mono tabular-nums font-medium">{item.lineTotal}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-dashed border-slate-300 pt-3 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatPKR(invoice.subtotal)}</span>
            </div>
            {invoice.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatPKR(invoice.discountAmount)}</span>
              </div>
            )}
            {invoice.taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span className="font-mono tabular-nums">{formatPKR(invoice.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatPKR(invoice.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Amount Paid</span>
              <span className="font-mono tabular-nums">{formatPKR(invoice.amountPaid)}</span>
            </div>
            {invoice.cashTendered !== undefined && invoice.cashTendered > 0 && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Cash Tendered</span>
                  <span className="font-mono tabular-nums">{formatPKR(invoice.cashTendered)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Change Returned</span>
                  <span className="font-mono tabular-nums">{formatPKR(invoice.changeReturned ?? 0)}</span>
                </div>
              </>
            )}
            {invoice.remainingBalance > 0 && (
              <div className="flex justify-between text-orange-700 font-semibold">
                <span>Remaining Balance (Khata)</span>
                <span className="font-mono tabular-nums">{formatPKR(invoice.remainingBalance)}</span>
              </div>
            )}
          </div>

          <p className="text-center text-[11px] text-slate-500 pt-3 border-t border-dashed border-slate-300">
            Thank you for shopping at {business.name}. Prices in {business.currency}.
          </p>
        </div>
      </div>
    </div>
  );
};
