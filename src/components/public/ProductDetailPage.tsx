import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, MessageCircle, Minus, Plus, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { buildWhatsAppOrderUrl, formatPKR } from '../../utils/formatters';
import { SafeImage } from '../shared/SafeImage';
import { ProductCard } from './ProductCard';

interface ProductDetailPageProps {
  productId: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ productId }) => {
  const { products, activeBusiness, addToCart, navigate } = useStore();
  const product = products.find((p) => p.id === productId);
  const [quantity, setQuantity] = useState(1);

  const images = useMemo(() => {
    if (!product) return [];
    const arr = [product.imageUrl, ...(product.galleryImages || [])].filter(Boolean) as string[];
    return arr.length ? arr : [''];
  }, [product]);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    setQuantity(1);
    setActiveImage(0);
  }, [productId]);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Product not found</h1>
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="px-4 min-h-[42px] bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  const related = products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 3);

  const hasDiscount =
    typeof product.originalPrice === 'number' && product.originalPrice > product.sellingPrice;
  const discountPct = hasDiscount
    ? Math.round(((product.originalPrice! - product.sellingPrice) / product.originalPrice!) * 100)
    : 0;
  const step = product.unit === 'kg' || product.unit === 'litre' ? 0.5 : 1;

  const waUrl = buildWhatsAppOrderUrl({
    whatsappNumber: activeBusiness.whatsappNumber || '03001234567',
    businessName: activeBusiness.name,
    orderNumber: 'INQUIRY',
    customerName: 'Store Shopper',
    customerPhone: 'Via Storefront',
    deliveryAddress: activeBusiness.city,
    city: activeBusiness.city,
    items: [
      {
        name: product.name,
        quantity,
        unit: product.unit,
        unitPrice: product.sellingPrice,
        lineTotal: product.sellingPrice * quantity,
      },
    ],
    totalAmount: product.sellingPrice * quantity,
    paymentMethod: 'Cash on Delivery',
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12 sm:space-y-14">
      <button
        type="button"
        onClick={() => navigate('/catalog')}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Sticky Gallery Left */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
            <SafeImage
              src={images[activeImage]}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            {hasDiscount && (
              <span className="absolute top-4 left-4 bg-orange-600 text-white text-xs font-semibold px-2.5 py-1 rounded-md tabular-nums">
                Save {discountPct}%
              </span>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {images.map((img, idx) => (
                <button
                  key={`${img}_${idx}`}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`w-20 h-16 shrink-0 rounded-lg overflow-hidden border-2 transition-colors ${
                    activeImage === idx ? 'border-emerald-700' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module Right */}
        <div className="lg:col-span-6 bg-[#F7F9F8] border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>{product.categoryName}</span>
            {product.brand && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.brand}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono">SKU {product.sku}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight">
            {product.name}
          </h1>

          <div className="flex flex-wrap items-baseline gap-3 pb-4 border-b border-slate-200">
            <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {formatPKR(product.sellingPrice)}
            </span>
            <span className="text-sm text-slate-500">per {product.unit}</span>
            {hasDiscount && (
              <span className="text-base text-slate-400 line-through font-mono tabular-nums">
                {formatPKR(product.originalPrice)}
              </span>
            )}
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {product.description || `Fresh ${product.name} packed hygienically at ${activeBusiness.name}.`}
          </p>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl p-3.5">
            <span className={product.stockQty > 0 ? 'text-emerald-800 font-semibold inline-flex items-center gap-1.5' : 'text-rose-700 font-semibold'}>
              {product.stockQty > 0 && <Check className="w-3.5 h-3.5" />}
              {product.stockQty > 0 ? `${product.stockQty} ${product.unit} in stock` : 'Out of stock'}
            </span>
            {product.batchNumber && (
              <span className="font-mono text-slate-500">Batch: {product.batchNumber}</span>
            )}
            {product.expiryDate && (
              <span className="font-mono text-slate-500">Exp: {product.expiryDate}</span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <div className="inline-flex items-center justify-between bg-white border border-slate-300 rounded-lg min-h-[46px]">
              <button
                type="button"
                disabled={product.stockQty <= 0}
                onClick={() => setQuantity((q) => Math.max(step, Number((q - step).toFixed(2))))}
                className="px-3.5 min-h-[46px] text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-l-lg"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-mono tabular-nums font-semibold">
                {product.stockQty <= 0 ? 0 : quantity} {product.unit}
              </span>
              <button
                type="button"
                disabled={product.stockQty <= 0 || quantity >= product.stockQty}
                onClick={() =>
                  setQuantity((q) =>
                    Math.min(product.stockQty, Number((q + step).toFixed(2))),
                  )
                }
                className="px-3.5 min-h-[46px] text-slate-700 hover:bg-slate-50 disabled:opacity-40 rounded-r-lg"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={product.stockQty <= 0}
              onClick={() => addToCart(product, quantity)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 min-h-[46px] bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 disabled:bg-slate-300 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Basket — {formatPKR(product.sellingPrice * quantity)}
            </button>
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-100 transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-emerald-700" />
            Quick Order on WhatsApp
          </a>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Same-day dispatch in {activeBusiness.city}</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Freshness &amp; weight verified</span>
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="space-y-6 pt-8 border-t border-slate-200">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
