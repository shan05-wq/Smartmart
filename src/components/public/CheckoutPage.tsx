import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, ShieldAlert } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { placePublicOrder } from '../../services/firestoreService';
import type { OrderPaymentMethod } from '../../types/domain';
import { buildWhatsAppOrderUrl, formatPKR } from '../../utils/formatters';
import { checkoutOrderSchema } from '../../utils/validation';
import { CheckoutAddressAutocomplete } from '../shared/StoreGoogleMap';

const PAYMENT_OPTIONS: { id: OrderPaymentMethod; label: string; note: string }[] = [
  { id: 'cod', label: 'Cash on Delivery (COD)', note: 'Pay cash at your doorstep upon delivery.' },
  { id: 'cash_at_store', label: 'Cash at Store Pickup', note: 'Pay in person when picking up your basket.' },
  { id: 'easypaisa', label: 'Easypaisa Transfer', note: 'Manual mobile wallet transfer (marked Pending Verification).' },
  { id: 'jazzcash', label: 'JazzCash Transfer', note: 'Manual mobile wallet transfer (marked Pending Verification).' },
  { id: 'bank_transfer', label: 'Bank Transfer (IBFT)', note: 'Manual bank transfer (marked Pending Verification).' },
];

export const CheckoutPage: React.FC = () => {
  const {
    cart,
    cartSubtotal,
    activeBusiness,
    isDemoPreviewOnly,
    clearCart,
    navigate,
    notify,
  } = useStore();

  const areas = activeBusiness.deliveryAreas?.length
    ? activeBusiness.deliveryAreas
    : ['Gulberg', 'DHA', 'Model Town', 'Johar Town'];

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState(activeBusiness.city || 'Lahore');
  const [area, setArea] = useState(areas[0] || '');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalAmount: number;
    whatsappUrl: string;
    paymentStatus: string;
  } | null>(null);

  const freeThreshold = activeBusiness.freeDeliveryThreshold ?? 3000;
  const baseDeliveryFee = activeBusiness.deliveryFee ?? 150;
  const deliveryFee =
    paymentMethod === 'cash_at_store' || cartSubtotal === 0 || cartSubtotal >= freeThreshold
      ? 0
      : baseDeliveryFee;
  const grandTotal = cartSubtotal + deliveryFee;

  const isManualTransfer =
    paymentMethod === 'bank_transfer' ||
    paymentMethod === 'easypaisa' ||
    paymentMethod === 'jazzcash';

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      notify('Your cart is empty.', 'error');
      return;
    }

    const parsed = checkoutOrderSchema.safeParse({
      customerName,
      customerPhone,
      deliveryAddress,
      city,
      area,
      notes,
      paymentMethod,
    });

    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Please check your delivery details.', 'error');
      return;
    }

    if (isDemoPreviewOnly) {
      notify(
        'Store is currently in preview mode. Sign in under Store Admin to initialize Firestore before placing live orders.',
        'error',
      );
      return;
    }

    setSubmitting(true);
    try {
      const items = cart.map((c) => ({
        productId: c.product.id,
        name: c.product.name,
        unit: c.product.unit,
        quantity: c.quantity,
        unitPrice: c.product.sellingPrice,
        lineTotal: Number((c.product.sellingPrice * c.quantity).toFixed(2)),
      }));

      // Server-side validation check
      const serverCheck = await fetch('/api/validate-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: activeBusiness.id,
          ...parsed.data,
          subtotal: cartSubtotal,
          deliveryFee,
          totalAmount: grandTotal,
          items,
        }),
      });
      if (!serverCheck.ok) {
        const errPayload = await serverCheck.json().catch(() => ({}));
        throw new Error(errPayload.error || 'Server order validation failed.');
      }

      const orderNumber = await placePublicOrder({
        businessId: activeBusiness.id,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        deliveryAddress: parsed.data.deliveryAddress,
        city: parsed.data.city,
        area: parsed.data.area,
        notes: parsed.data.notes,
        paymentMethod: parsed.data.paymentMethod,
        subtotal: cartSubtotal,
        discountAmount: 0,
        deliveryFee,
        totalAmount: grandTotal,
        items,
      });

      const whatsappUrl = buildWhatsAppOrderUrl({
        whatsappNumber: activeBusiness.whatsappNumber || '03001234567',
        businessName: activeBusiness.name,
        orderNumber,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        deliveryAddress: parsed.data.deliveryAddress,
        city: parsed.data.city,
        area: parsed.data.area,
        items,
        totalAmount: grandTotal,
        paymentMethod: PAYMENT_OPTIONS.find((p) => p.id === paymentMethod)?.label || paymentMethod,
      });

      setConfirmedOrder({
        orderNumber,
        totalAmount: grandTotal,
        whatsappUrl,
        paymentStatus: isManualTransfer ? 'Pending Verification' : 'Unpaid (Cash)',
      });
      clearCart();
      notify(`Order ${orderNumber} placed successfully.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to place order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-10 space-y-6 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-emerald-700" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Order Confirmed</h1>
            <p className="text-sm text-slate-600">
              Your order reference is{' '}
              <span className="font-mono font-bold text-slate-900">{confirmedOrder.orderNumber}</span>
            </p>
            <p className="text-xs text-slate-500">
              Payment Status: <span className="font-semibold text-slate-800">{confirmedOrder.paymentStatus}</span> · Total:{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatPKR(confirmedOrder.totalAmount)}
              </span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <a
              href={confirmedOrder.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Send Order Details on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => navigate(`/track?order=${encodeURIComponent(confirmedOrder.orderNumber)}`)}
              className="px-5 min-h-[44px] border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors"
            >
              Track Order
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
          Fast Dispatch
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Checkout</h1>
        <p className="text-sm text-slate-500 mt-1">
          Complete your delivery details or send your basket directly to {activeBusiness.name} via WhatsApp.
        </p>
      </div>

      {cart.length === 0 ? (
        <div className="p-10 sm:p-12 bg-[#F7F9F8] border border-slate-200 rounded-2xl text-center space-y-3.5">
          <div className="text-base font-semibold text-slate-900">Your basket is empty</div>
          <p className="text-xs text-slate-500">Explore our fresh aisles before heading to checkout.</p>
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="px-4 min-h-[40px] bg-emerald-800 text-white text-xs font-semibold rounded-lg hover:bg-emerald-900"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">Delivery &amp; Contact Information</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Hamza Tariq"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pakistani Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Delivery Area</label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                  <option value="Other Area">Other Area</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Complete Street Address *
              </label>
              <CheckoutAddressAutocomplete
                onSelectAddress={(formatted, detectedCity) => {
                  setDeliveryAddress(formatted);
                  if (detectedCity) setCity(detectedCity);
                  notify('Address filled from Google Places.', 'info');
                }}
              />
              <input
                type="text"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="House / Flat #, Street, Block"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred delivery window or ripeness notes..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:outline-none"
              />
            </div>

            <div className="pt-2 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Payment Method</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PAYMENT_OPTIONS.map((opt) => (
                  <label
                    key={opt.id}
                    className={`p-3.5 border rounded-xl cursor-pointer transition-colors ${
                      paymentMethod === opt.id
                        ? 'border-emerald-800 bg-emerald-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === opt.id}
                        onChange={() => setPaymentMethod(opt.id)}
                        className="w-4 h-4 text-emerald-700"
                      />
                      <span className="text-sm font-semibold text-slate-900">{opt.label}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 pl-6">{opt.note}</p>
                  </label>
                ))}
              </div>

              {isManualTransfer && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    Automated payment gateway APIs are not connected. Manual Easypaisa, JazzCash,
                    and Bank Transfer orders are saved as <strong>Pending Verification</strong>{' '}
                    until our cashier confirms receipt.
                  </span>
                </div>
              )}
            </div>
          </div>

          <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-[#F7F9F8] border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">Order Summary</h2>
            <div className="divide-y divide-slate-200 text-sm">
              {cart.map(({ product, quantity }) => (
                <div key={product.id} className="py-2.5 flex justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{product.name}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {quantity} {product.unit} × {formatPKR(product.sellingPrice)}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatPKR(product.sellingPrice * quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPKR(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Delivery Fee</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatPKR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-lg font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatPKR(grandTotal)}</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] px-4 bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Placing Order...' : `Confirm Order (${formatPKR(grandTotal)})`}
              </button>

              <a
                href={buildWhatsAppOrderUrl({
                  whatsappNumber: activeBusiness.whatsappNumber || '03001234567',
                  businessName: activeBusiness.name,
                  orderNumber: 'WHATSAPP-DRAFT',
                  customerName: customerName || 'Customer',
                  customerPhone: customerPhone || 'Not provided',
                  deliveryAddress: deliveryAddress || 'Not provided',
                  city,
                  area,
                  items: cart.map((c) => ({
                    name: c.product.name,
                    quantity: c.quantity,
                    unit: c.product.unit,
                    unitPrice: c.product.sellingPrice,
                    lineTotal: c.product.sellingPrice * c.quantity,
                  })),
                  totalAmount: grandTotal,
                  paymentMethod: PAYMENT_OPTIONS.find((p) => p.id === paymentMethod)?.label || paymentMethod,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-100 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                Order Directly via WhatsApp
              </a>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
};
