import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { GENERATED_STORE_IMAGES } from '../../services/demoSeed';
import { subscribeToNewsletter } from '../../services/firestoreService';
import { formatPKR, normalizePakistaniPhone } from '../../utils/formatters';
import { SafeImage } from '../shared/SafeImage';
import { ProductCard } from './ProductCard';

type CollectionTab = 'best_sellers' | 'offers' | 'fresh' | 'essentials' | 'new_arrivals';

export const HomePage: React.FC = () => {
  const {
    activeBusiness,
    isDemoPreviewOnly,
    categories,
    products,
    offers,
    reviews,
    addToCart,
    navigate,
    notify,
  } = useStore();
  const [activeTab, setActiveTab] = useState<CollectionTab>('best_sellers');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const displayedProducts = useMemo(() => {
    if (activeTab === 'best_sellers') {
      const best = products.filter((p) => p.isBestSeller);
      return (best.length ? best : products).slice(0, 6);
    }
    if (activeTab === 'offers') {
      const discounted = products.filter(
        (p) => typeof p.originalPrice === 'number' && p.originalPrice > p.sellingPrice,
      );
      return (discounted.length ? discounted : products).slice(0, 6);
    }
    if (activeTab === 'fresh') {
      const fresh = products.filter(
        (p) =>
          p.categoryName.toLowerCase().includes('produce') ||
          p.categoryName.toLowerCase().includes('dairy'),
      );
      return (fresh.length ? fresh : products).slice(0, 6);
    }
    if (activeTab === 'essentials') {
      const essentials = products.filter(
        (p) =>
          p.categoryName.toLowerCase().includes('pantry') ||
          p.categoryName.toLowerCase().includes('tea'),
      );
      return (essentials.length ? essentials : products).slice(0, 6);
    }
    const arrivals = products.filter((p) => p.isNewArrival);
    return (arrivals.length ? arrivals : products).slice(0, 6);
  }, [activeTab, products]);

  const bestSellersList = useMemo(() => {
    const sorted = [...products].sort((a, b) => (b.popularityScore ?? 0) - (a.popularityScore ?? 0));
    return sorted.slice(0, 4);
  }, [products]);

  const dailyDealProducts = useMemo(() => {
    const discounted = products.filter(
      (p) => typeof p.originalPrice === 'number' && p.originalPrice > p.sellingPrice,
    );
    return (discounted.length ? discounted : products).slice(0, 3);
  }, [products]);

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || !newsletterEmail.includes('@')) {
      notify('Enter a valid email address for promotional updates.', 'error');
      return;
    }
    if (isDemoPreviewOnly) {
      notify('Initialize a store in Firestore first before saving newsletter subscribers.', 'error');
      return;
    }
    setSubscribing(true);
    try {
      await subscribeToNewsletter(activeBusiness.id, newsletterEmail.trim());
      setSubscribed(true);
      setNewsletterEmail('');
      notify('Subscribed to weekly SmartMart grocery specials.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save subscription right now.', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  const whatsappDirect = `https://wa.me/${normalizePakistaniPhone(
    activeBusiness.whatsappNumber || '03001234567',
  )}?text=${encodeURIComponent(`Assalam-o-Alaikum ${activeBusiness.name}, I would like to place a grocery order.`)}`;

  const freeThreshold = activeBusiness.freeDeliveryThreshold ?? 3000;
  const activePromo = offers.find((o) => o.isActive) || offers[0];

  return (
    <div className="bg-white">
      {/* 1. FreshCart-Style Soft Sage Hero Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-8">
        <div className="relative rounded-2xl overflow-hidden border border-emerald-100 bg-gradient-to-br from-[#E6F4E7] via-[#F2F9F3] to-[#E3F1E5] p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 border border-emerald-200 text-xs font-semibold text-[#15803D]">
                <span>{activeBusiness.city}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Open {activeBusiness.openingHours || '08:00 AM'} – {activeBusiness.closingHours || '11:30 PM'}
                </span>
              </div>

              <h1 className="text-[clamp(2rem,4vw,3.35rem)] font-bold text-[#14532D] tracking-tight leading-[1.08] [text-wrap:balance]">
                Fresh Groceries, Better Every Day
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
                {activeBusiness.description ||
                  'Handpicked farm freshness, aged Super Kernel Basmati, chilled dairy, and household essentials delivered fast to your doorstep.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/catalog')}
                  className="inline-flex items-center justify-center gap-2 px-6 min-h-[46px] bg-[#15803D] text-white text-sm font-semibold rounded-lg hover:bg-[#166534] transition-colors shadow-xs"
                >
                  Shop Fresh Now
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="inline-flex items-center gap-2.5 px-4 min-h-[46px] bg-white border border-emerald-100 rounded-lg shadow-2xs">
                  <Truck className="w-4 h-4 text-[#15803D] shrink-0" />
                  <div className="leading-tight">
                    <div className="text-xs font-bold text-slate-900">Free Delivery</div>
                    <div className="text-[11px] text-slate-500">
                      On orders above {formatPKR(freeThreshold)}
                    </div>
                  </div>
                </div>

                <a
                  href={whatsappDirect}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] bg-white/90 border border-emerald-200 text-[#15803D] text-xs font-semibold rounded-lg hover:bg-white transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Order on WhatsApp
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative">
              <div className="aspect-[16/10] sm:aspect-[4/3] rounded-2xl overflow-hidden border border-white/80 shadow-md bg-white">
                <SafeImage
                  src={GENERATED_STORE_IMAGES.hero}
                  alt={`${activeBusiness.name} fresh produce and pantry counter`}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="hidden sm:flex flex-col items-center justify-center text-center w-24 h-24 rounded-full bg-white border-2 border-emerald-100 shadow-lg absolute -bottom-3 right-4 p-2">
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mb-0.5" />
                <span className="text-[11px] font-bold text-[#14532D] leading-tight">
                  100% Fresh Guarantee
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick Category Tiles Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {categories.slice(0, 4).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/catalog?category=${encodeURIComponent(cat.id)}`)}
              className="group bg-white border border-slate-200/90 rounded-xl p-3 flex flex-col items-center text-center gap-2.5 hover:border-emerald-300 hover:shadow-sm transition-all"
            >
              <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-50">
                <SafeImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-[#15803D]">
                {cat.name}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="group bg-[#F7F9F8] border border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-center justify-center text-center gap-2.5 hover:border-[#15803D] hover:bg-emerald-50/40 transition-all col-span-2 sm:col-span-1"
          >
            <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 group-hover:text-[#15803D] group-hover:border-emerald-300 transition-colors">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-[#15803D]">
              View All Categories
            </span>
          </button>
        </div>
      </section>

      {/* 3. Three-Card Promotional Trio */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Active Offer / Weekend Special */}
          <div className="rounded-2xl p-6 bg-gradient-to-br from-[#E2F3E4] to-[#EFF8F0] border border-emerald-100 flex flex-col justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#15803D]">Weekend Special</span>
              <h2 className="text-xl font-bold text-slate-900 leading-snug">
                {activePromo
                  ? activePromo.discountType === 'percentage'
                    ? `Up to ${activePromo.discountValue}% OFF`
                    : `Save ${formatPKR(activePromo.discountValue)}`
                  : 'Seasonal Produce Deals'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {activePromo?.title || 'Fresh fruits, organic vegetables & daily dairy bundles.'}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => navigate('/offers')}
                className="px-4 min-h-[38px] bg-[#15803D] text-white text-xs font-semibold rounded-lg hover:bg-[#166534] transition-colors"
              >
                Shop Now
              </button>
            </div>
          </div>

          {/* Card 2: Pantry Savings */}
          <div className="rounded-2xl p-6 bg-gradient-to-br from-[#FEF3C7] to-[#FFFBEB] border border-amber-200/80 flex flex-col justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-amber-800">Pantry Savings</span>
              <h2 className="text-xl font-bold text-slate-900 leading-snug">
                Monthly Ration &amp; Grains
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Aged Super Kernel Basmati, cooking oils, and everyday kitchen staples.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => navigate('/catalog?category=cat_pantry')}
                className="px-4 min-h-[38px] bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors"
              >
                Shop Pantry
              </button>
            </div>
          </div>

          {/* Card 3: WhatsApp Express */}
          <div className="rounded-2xl p-6 bg-gradient-to-br from-[#E0F2FE] to-[#F0F9FF] border border-sky-200/80 flex flex-col justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-sky-800">Express Desk</span>
              <h2 className="text-xl font-bold text-slate-900 leading-snug">
                Direct WhatsApp Ordering
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Send your monthly grocery list on WhatsApp with COD or Easypaisa/JazzCash.
              </p>
            </div>
            <div>
              <a
                href={whatsappDirect}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 min-h-[38px] bg-sky-700 text-white text-xs font-semibold rounded-lg hover:bg-sky-800 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Order on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Featured Products with Filter Tabs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Featured Products
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Live store pricing in PKR synced directly with counter stock.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/catalog')}
              className="lg:hidden inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] border border-slate-200 px-3 py-1.5 rounded-lg"
            >
              View All
            </button>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-50 border border-slate-200 rounded-xl">
              {(
                [
                  { id: 'best_sellers', label: 'Best Sellers' },
                  { id: 'offers', label: "Today's Offers" },
                  { id: 'fresh', label: 'Produce & Dairy' },
                  { id: 'essentials', label: 'Pantry Staples' },
                  { id: 'new_arrivals', label: 'New Arrivals' },
                ] as { id: CollectionTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-[#15803D] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigate('/catalog')}
              className="hidden lg:inline-flex items-center gap-1 text-xs font-semibold text-slate-700 border border-slate-200 px-3.5 min-h-[38px] rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              View All
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {displayedProducts.map((prod) => (
            <ProductCard key={prod.id} product={prod} />
          ))}
        </div>
      </section>

      {/* 5. Split Section: Best Sellers Ranked List + Today's Deals Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Best Sellers Ranked List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Best Sellers</h2>
              <button
                type="button"
                onClick={() => navigate('/catalog?sort=popular')}
                className="text-xs font-semibold text-[#15803D] border border-slate-200 px-2.5 py-1 rounded-md hover:bg-emerald-50"
              >
                View All
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {bestSellersList.map((item, idx) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 inline-flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${item.id}`)}
                      className="w-11 h-11 rounded-lg overflow-hidden bg-slate-50 border border-slate-100 shrink-0"
                    >
                      <SafeImage src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${item.id}`)}
                        className="text-left block text-xs font-semibold text-slate-900 truncate hover:text-[#15803D]"
                      >
                        {item.name}
                      </button>
                      <div className="text-[11px] text-slate-500">Per {item.unit}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold font-mono tabular-nums text-slate-900">
                      {formatPKR(item.sellingPrice)}
                    </span>
                    <button
                      type="button"
                      disabled={item.stockQty <= 0}
                      onClick={() => addToCart(item, 1)}
                      aria-label={`Add ${item.name} to basket`}
                      className="w-7 h-7 rounded-md bg-emerald-50 text-[#15803D] hover:bg-[#15803D] hover:text-white inline-flex items-center justify-center disabled:opacity-40 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Today's Deals Grid */}
          <div className="lg:col-span-8 bg-[#F7F9F8] border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-bold text-slate-900">Daily Deals</h2>
                {activePromo && (
                  <span className="px-2.5 py-1 bg-[#15803D] text-white text-[11px] font-semibold font-mono rounded-md">
                    Valid until {activePromo.endDate}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/offers')}
                className="text-xs font-semibold text-[#15803D] bg-white border border-slate-200 px-3 py-1 rounded-md hover:bg-emerald-50"
              >
                View All
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {dailyDealProducts.map((prod) => (
                <ProductCard key={prod.id} product={prod} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. 4-Column Service Guarantee Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
        <div className="bg-[#F2F9F3] border border-emerald-100 rounded-2xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-emerald-100 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-[#15803D]" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Fast Delivery</div>
              <div className="text-xs text-slate-500">
                Same-day in {activeBusiness.city} · Free over {formatPKR(freeThreshold)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-emerald-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#15803D]" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Fresh Guarantee</div>
              <div className="text-xs text-slate-500">100% Farm Fresh &amp; Batch Verified</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-emerald-100 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5 text-[#15803D]" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Easy Returns</div>
              <div className="text-xs text-slate-500">Doorstep freshness replacement</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-emerald-100 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-[#15803D]" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Flexible Payments</div>
              <div className="text-xs text-slate-500">COD, Easypaisa, JazzCash &amp; Loyalty</div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Storefront Loyalty + Location Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#14532D] text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                SmartMart Loyalty Rewards
              </div>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                Earn points on every grocery bill.
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                Spend{' '}
                <strong className="font-mono text-white">
                  {formatPKR(activeBusiness.loyaltySpendUnit ?? 5000)}
                </strong>{' '}
                to earn{' '}
                <strong className="font-mono text-white">
                  {activeBusiness.loyaltyPointsPerUnit ?? 200} points
                </strong>{' '}
                using your Pakistani mobile number at checkout or in-store POS.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => navigate('/loyalty')}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] bg-white text-[#14532D] text-xs font-semibold rounded-lg hover:bg-emerald-50 transition-colors"
              >
                Calculate Points &amp; Rules
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="bg-[#F7F9F8] border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                <MapPin className="w-4 h-4" />
                Visit Our Storefront
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {activeBusiness.name} — {activeBusiness.city}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {activeBusiness.address || 'Plot 14, Main Boulevard, Gulberg III, Lahore'}
                <br />
                <span className="text-slate-500">
                  Delivery areas:{' '}
                  {(activeBusiness.deliveryAreas || ['Gulberg', 'DHA', 'Model Town']).join(' · ')}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/location')}
                className="px-4 min-h-[40px] bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors"
              >
                Live Map &amp; Directions
              </button>
              <button
                type="button"
                onClick={() => navigate('/track')}
                className="px-4 min-h-[40px] bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-100 transition-colors"
              >
                Track Order
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Customer Reviews Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">What Our Customers Say</h2>
          {activeBusiness.mapsReviewUrl && (
            <a
              href={activeBusiness.mapsReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[#15803D] border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-emerald-50"
            >
              Write a Review
            </a>
          )}
        </div>

        {reviews.length === 0 ? (
          <div className="p-6 bg-[#F7F9F8] border border-slate-200 rounded-xl text-sm text-slate-600">
            No customer reviews published for {activeBusiness.name} yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {reviews.slice(0, 3).map((rev) => (
              <div
                key={rev.id}
                className="p-5 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs"
              >
                <div className="flex items-center gap-0.5 text-amber-500">
                  {Array.from({ length: Math.min(5, Math.max(1, rev.rating)) }).map((_, idx) => (
                    <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  &ldquo;{rev.comment}&rdquo;
                </p>
                <div className="text-xs font-bold text-slate-900 pt-1">— {rev.reviewerName}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 9. Full-Width Emerald Newsletter Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
        <div className="bg-[#15803D] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Stay Fresh. Stay Updated.</h2>
            <p className="text-xs sm:text-sm text-emerald-100">
              Subscribe to receive weekly seasonal produce alerts &amp; weekend family bundles.
            </p>
          </div>

          <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto lg:min-w-[420px]">
            <input
              type="email"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="flex-1 min-h-[44px] px-4 py-2 text-sm bg-white text-slate-900 placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-300"
            />
            <button
              type="submit"
              disabled={subscribing}
              className="px-6 min-h-[44px] bg-[#FBBF24] text-slate-950 text-xs font-bold rounded-lg hover:bg-amber-300 disabled:opacity-60 whitespace-nowrap transition-colors"
            >
              {subscribing ? 'Saving...' : subscribed ? 'Subscribed' : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
