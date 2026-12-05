import React, { useEffect } from 'react';
import { ArrowRight, MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { buildWhatsAppOrderUrl, formatPKR } from '../../utils/formatters';
import { SafeImage } from '../shared/SafeImage';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeFromCart,
    activeBusiness,
    navigate,
  } = useStore();

  useEffect(() => {
    if (!cartDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartDrawerOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [cartDrawerOpen, setCartDrawerOpen]);

  if (!cartDrawerOpen) return null;

  const freeThreshold = activeBusiness.freeDeliveryThreshold ?? 3000;
  const baseDeliveryFee = activeBusiness.deliveryFee ?? 150;
  const deliveryFee = cartSubtotal === 0 || cartSubtotal >= freeThreshold ? 0 : baseDeliveryFee;
  const grandTotal = cartSubtotal + deliveryFee;
  const freeProgressPct = Math.min(100, Math.round((cartSubtotal / Math.max(1, freeThreshold)) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Your Grocery Basket"
      onClick={() => setCartDrawerOpen(false)}
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-emerald-800" />
            <h2 className="text-base font-bold text-slate-900">Your Grocery Basket</h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close cart"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center space-y-3.5">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto">
                <ShoppingBag className="w-7 h-7 text-slate-400" />
              </div>
              <div className="text-sm font-semibold text-slate-900">Your basket is empty</div>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Add fresh produce, pantry staples, or dairy from the catalog to get started.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/catalog');
                }}
                className="px-4 min-h-[40px] text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 transition-colors"
              >
                Browse Catalog
              </button>
            </div>
          ) : (
            cart.map(({ product, quantity }) => (
              <div
                key={product.id}
                className="flex gap-3.5 pb-4 border-b border-slate-100 last:border-b-0"
              >
                <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                  <SafeImage
                    src={product.imageUrl}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">{product.name}</h3>
                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      aria-label={`Remove ${product.name}`}
                      className="text-slate-400 hover:text-rose-600 p-1.5 -mr-1.5 rounded-md hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatPKR(product.sellingPrice)} / {product.unit}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, quantity - 1)}
                        className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center text-slate-600 hover:bg-white rounded-l-lg"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-mono tabular-nums font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, quantity + 1)}
                        className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center text-slate-600 hover:bg-white rounded-r-lg"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                      {formatPKR(product.sellingPrice * quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-5 border-t border-slate-200 bg-[#F7F9F8] space-y-4">
            {/* Free delivery threshold indicator */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-emerald-900">
                  {cartSubtotal >= freeThreshold
                    ? `Unlocked free delivery in ${activeBusiness.city}`
                    : `Add ${formatPKR(freeThreshold - cartSubtotal)} more for free delivery`}
                </span>
                <span className="font-mono tabular-nums text-slate-500">{freeProgressPct}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-700 rounded-full transition-all duration-300"
                  style={{ width: `${freeProgressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPKR(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Delivery ({activeBusiness.city})</span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatPKR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">{formatPKR(grandTotal)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-[#15803D] text-white text-sm font-semibold rounded-lg hover:bg-[#166534] transition-colors"
              >
                Proceed to Checkout
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href={buildWhatsAppOrderUrl({
                  whatsappNumber: activeBusiness.whatsappNumber || '03001234567',
                  businessName: activeBusiness.name,
                  orderNumber: 'WHATSAPP-BASKET',
                  customerName: 'Store Shopper',
                  customerPhone: 'Via Website Basket',
                  deliveryAddress: activeBusiness.city,
                  city: activeBusiness.city,
                  items: cart.map((c) => ({
                    name: c.product.name,
                    quantity: c.quantity,
                    unit: c.product.unit,
                    unitPrice: c.product.sellingPrice,
                    lineTotal: Number((c.product.sellingPrice * c.quantity).toFixed(2)),
                  })),
                  totalAmount: grandTotal,
                  paymentMethod: 'Cash on Delivery',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[42px] bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#15803D]" />
                Order Basket on WhatsApp
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
