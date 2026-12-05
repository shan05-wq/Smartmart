import React from 'react';
import { Minus, Plus, ShoppingCart } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Product } from '../../types/domain';
import { formatPKR } from '../../utils/formatters';
import { SafeImage } from '../shared/SafeImage';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { cart, addToCart, updateCartQty, navigate } = useStore();

  const cartItem = cart.find((c) => c.product.id === product.id);
  const hasDiscount =
    typeof product.originalPrice === 'number' && product.originalPrice > product.sellingPrice;
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.sellingPrice) / product.originalPrice!) * 100)
    : 0;
  const outOfStock = product.stockQty <= 0;

  return (
    <article className="group bg-white border border-slate-200/90 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
      <button
        type="button"
        onClick={() => navigate(`/product/${product.id}`)}
        className="relative aspect-[4/3] w-full bg-slate-50 overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
      >
        <SafeImage
          src={product.imageUrl}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {hasDiscount && (
          <span className="absolute top-2.5 left-2.5 bg-rose-600 text-white text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md tabular-nums shadow-xs">
            {discountPct}% OFF
          </span>
        )}
      </button>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-slate-400 truncate">
            {product.categoryName}
            {product.brand ? ` · ${product.brand}` : ''}
          </div>

          <button
            type="button"
            onClick={() => navigate(`/product/${product.id}`)}
            className="text-left block w-full focus-visible:outline-none"
          >
            <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[2.45rem] group-hover:text-[#15803D] transition-colors">
              {product.name}
            </h3>
          </button>

          <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span>Per {product.unit}</span>
            <span className={outOfStock ? 'text-rose-700 font-semibold' : 'text-[#15803D] font-medium'}>
              {outOfStock ? 'Out of stock' : `${product.stockQty} left`}
            </span>
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
              {formatPKR(product.sellingPrice)}
            </span>
            {hasDiscount && (
              <>
                <span className="text-xs text-slate-400 line-through font-mono tabular-nums">
                  {formatPKR(product.originalPrice)}
                </span>
                <span className="text-[11px] font-bold text-[#15803D] tabular-nums">
                  {discountPct}% OFF
                </span>
              </>
            )}
          </div>

          {cartItem ? (
            <div className="flex items-center justify-between border border-[#15803D] bg-emerald-50/70 rounded-lg min-h-[38px]">
              <button
                type="button"
                onClick={() => updateCartQty(product.id, cartItem.quantity - 1)}
                aria-label={`Decrease ${product.name} quantity`}
                className="px-3 min-h-[38px] text-[#15803D] hover:bg-emerald-100 rounded-l-lg transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold font-mono tabular-nums text-emerald-950">
                {cartItem.quantity} in basket
              </span>
              <button
                type="button"
                disabled={cartItem.quantity >= product.stockQty}
                onClick={() => updateCartQty(product.id, cartItem.quantity + 1)}
                aria-label={`Increase ${product.name} quantity`}
                className="px-3 min-h-[38px] text-[#15803D] hover:bg-emerald-100 disabled:opacity-40 rounded-r-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addToCart(product, 1)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-[#15803D] hover:text-white hover:border-[#15803D] disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 transition-colors"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              {outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
