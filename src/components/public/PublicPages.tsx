import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Search,
  Star,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { lookupOrderTracking, submitContactInquiry } from '../../services/firestoreService';
import type { OrderTracking } from '../../types/domain';
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDateISO,
  normalizePakistaniPhone,
} from '../../utils/formatters';
import { StoreGoogleMap } from '../shared/StoreGoogleMap';
import { ProductCard } from './ProductCard';

const ORDER_STEPS: { key: OrderTracking['status']; label: string }[] = [
  { key: 'pending', label: 'Order Placed' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'dispatched', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export const OffersPage: React.FC = () => {
  const { activeBusiness, offers, products } = useStore();
  const todayISO = getKarachiDateISO();
  const discounted = products.filter(
    (p) => typeof p.originalPrice === 'number' && p.originalPrice > p.sellingPrice,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
      <div className="border-b border-slate-200 pb-6">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-orange-700 mb-1">
          Seasonal Specials
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Offers &amp; Discounts
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Active campaigns and discounted pantry staples available in-store and online.
        </p>
      </div>

      {offers.length > 0 && (
        <div className="space-y-6">
          {offers.map((off) => {
            const status = !off.isActive
              ? 'Paused'
              : todayISO < off.startDate
                ? 'Scheduled'
                : todayISO > off.endDate
                  ? 'Ended'
                  : 'Active';
            const featuredProducts = (off.featuredProductIds || [])
              .map((id) => products.find((p) => p.id === id))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));

            const waDealUrl = `https://wa.me/${normalizePakistaniPhone(
              activeBusiness.whatsappNumber || '03001234567',
            )}?text=${encodeURIComponent(
              `Assalam-o-Alaikum ${activeBusiness.name}, I would like to claim the "${off.title}" offer.`,
            )}`;

            return (
              <div
                key={off.id}
                className="p-6 bg-[#F7F9F8] border border-orange-200 rounded-2xl space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="uppercase tracking-wider text-orange-700">
                        {off.discountType === 'percentage'
                          ? `${off.discountValue}% Off`
                          : `${formatPKR(off.discountValue)} Off`}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500">
                        {off.startDate} to {off.endDate}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          status === 'Active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : status === 'Scheduled'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">{off.title}</h2>
                    {off.description && (
                      <p className="text-sm text-slate-600 leading-relaxed">{off.description}</p>
                    )}
                  </div>

                  <a
                    href={waDealUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] bg-[#15803D] text-white text-xs font-semibold rounded-lg hover:bg-[#166534] whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Order Deal on WhatsApp
                  </a>
                </div>

                {featuredProducts.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-orange-200/70">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Featured Items in This Campaign
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {featuredProducts.map((prod) => (
                        <ProductCard key={prod.id} product={prod} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-5">
        <h2 className="text-xl font-bold text-slate-900">Discounted Products</h2>
        {discounted.length === 0 ? (
          <div className="p-8 bg-[#F7F9F8] border border-slate-200 rounded-2xl text-sm text-slate-600">
            No discounted items active right now. Check back soon for weekend specials.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {discounted.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const OrderTrackingPage: React.FC = () => {
  const { routePath } = useStore();
  const initialOrder = new URLSearchParams(routePath.split('?')[1] || '').get('order') || '';
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phoneLast4, setPhoneLast4] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const runLookup = useCallback(async (refNum: string, last4: string) => {
    setErrorMsg('');
    setResult(null);
    if (!refNum.trim()) {
      setErrorMsg('Enter your order number (e.g. SM-123456-789).');
      return;
    }
    setLoading(true);
    try {
      const rec = await lookupOrderTracking(refNum.trim());
      if (!rec) {
        setErrorMsg('No order found with that order number.');
      } else if (last4.trim() && rec.phoneLast4 !== last4.trim()) {
        setErrorMsg('The last 4 digits of your mobile number did not match this order.');
      } else {
        setResult(rec);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to look up order.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const queryOrder = new URLSearchParams(routePath.split('?')[1] || '').get('order') || '';
    if (queryOrder) {
      setOrderNumber(queryOrder);
      void runLookup(queryOrder, '');
    }
  }, [routePath, runLookup]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookup(orderNumber, phoneLast4);
  };

  const activeStepIndex = result ? ORDER_STEPS.findIndex((s) => s.key === result.status) : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
          Live Dispatch
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Track Your Order</h1>
        <p className="text-sm text-slate-500 mt-1">
          Enter your SmartMart order reference to view live dispatch and payment status.
        </p>
      </div>

      <form onSubmit={handleTrack} className="bg-[#F7F9F8] border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Order Number *</label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="SM-123456-789"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Last 4 Digits of Mobile (Optional)
            </label>
            <input
              type="text"
              maxLength={4}
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
              placeholder="4567"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
        >
          <Search className="w-4 h-4" />
          {loading ? 'Checking...' : 'Check Order Status'}
        </button>

        {errorMsg && <p className="text-sm text-rose-700 font-medium">{errorMsg}</p>}
      </form>

      {result && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <PackageCheck className="w-5 h-5 text-emerald-700" />
              <span className="font-mono font-bold text-slate-900">{result.orderNumber}</span>
            </div>
            <span
              className={`text-xs font-semibold capitalize px-3 py-1 rounded-md ${
                result.status === 'cancelled'
                  ? 'bg-rose-50 text-rose-800'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {result.status}
            </span>
          </div>

          {result.status === 'cancelled' ? (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-900">
              This order was cancelled. Contact our store desk if you need any assistance.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {ORDER_STEPS.map((step, index) => {
                const completed = activeStepIndex >= index;
                return (
                  <div
                    key={step.key}
                    className={`p-3 rounded-xl border text-xs transition-colors ${
                      completed
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${completed ? 'text-emerald-700' : 'text-slate-300'}`} />
                      <span>{step.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">City</div>
              <div className="font-medium text-slate-900">{result.city}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Items</div>
              <div className="font-mono tabular-nums font-medium">{result.itemsCount}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Payment Method &amp; Status</div>
              <div className="font-medium capitalize">
                {result.paymentMethod.replace('_', ' ')} ({result.paymentStatus.replace('_', ' ')})
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Total Amount</div>
              <div className="font-mono tabular-nums font-bold text-slate-900">
                {formatPKR(result.totalAmount)}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500 pt-3 border-t border-slate-100">
            Last updated: {formatKarachiDateTime(result.updatedAt)}
          </div>
        </div>
      )}
    </div>
  );
};

export const StoreLocationPage: React.FC = () => {
  const { activeBusiness } = useStore();
  const directionsUrl =
    activeBusiness.mapsUrl ||
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      `${activeBusiness.address || activeBusiness.name}, ${activeBusiness.city}, Pakistan`,
    )}`;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
          In-Person Storefront
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Store Location &amp; Hours
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Visit {activeBusiness.name} in person or check our local delivery zones.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Address</div>
              <p className="text-sm text-slate-600 mt-0.5">
                {activeBusiness.address || 'Plot 14, Main Boulevard, Gulberg III'}, {activeBusiness.city}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Opening Hours</div>
              <p className="text-sm text-slate-600 mt-0.5">
                Daily: {activeBusiness.openingHours || '08:00 AM'} – {activeBusiness.closingHours || '11:30 PM'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Phone className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-slate-900">Phone &amp; WhatsApp</div>
              <p className="text-sm text-slate-600 mt-0.5 font-mono">
                {activeBusiness.phone || '042-35761234'} · WhatsApp: {activeBusiness.whatsappNumber || '03001234567'}
              </p>
            </div>
          </div>

          {activeBusiness.deliveryAreas && activeBusiness.deliveryAreas.length > 0 && (
            <div className="pt-1 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Delivery Areas
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeBusiness.deliveryAreas.map((zone) => (
                  <span
                    key={zone}
                    className="px-2.5 py-1 bg-[#F2F9F3] border border-emerald-200 text-xs font-medium text-emerald-900 rounded-md"
                  >
                    {zone}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap gap-3">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 min-h-[42px] bg-[#15803D] text-white text-xs font-semibold rounded-lg hover:bg-[#166534]"
            >
              Get Google Maps Directions
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {activeBusiness.mapsReviewUrl && (
              <a
                href={activeBusiness.mapsReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 min-h-[42px] border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
              >
                <Star className="w-3.5 h-3.5 text-orange-600" />
                Leave a Google Review
              </a>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-2 shadow-2xs">
          <StoreGoogleMap business={activeBusiness} />
        </div>
      </div>
    </div>
  );
};

export const LoyaltyPublicPage: React.FC = () => {
  const { activeBusiness, navigate } = useStore();
  const spendUnit = Math.max(100, activeBusiness.loyaltySpendUnit ?? 5000);
  const pointsPerUnit = Math.max(1, activeBusiness.loyaltyPointsPerUnit ?? 200);
  const [monthlySpend, setMonthlySpend] = useState<number>(spendUnit * 3);
  const estimatedPoints = Math.floor(Math.max(0, monthlySpend) / spendUnit) * pointsPerUnit;
  const estimatedDiscountPKR = estimatedPoints;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
          Member Benefits
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Customer Loyalty Program
        </h1>
      </div>
      <div className="bg-[#14532D] text-white rounded-2xl p-7 sm:p-8 space-y-4">
        <div className="text-xs uppercase tracking-wider font-semibold text-emerald-300">
          How Points Work at {activeBusiness.name}
        </div>
        <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums">
          Spend {formatPKR(spendUnit)} = Earn {pointsPerUnit} Points
        </div>
        <p className="text-sm text-emerald-100/90 max-w-2xl leading-relaxed">
          Register your Pakistani mobile number with our store counter or when completing an order.
          Points are awarded once per completed invoice (1 point = Rs. 1 redemption value on future bills).
        </p>
      </div>

      {/* Interactive Points Estimator */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Rewards Points Estimator</h2>
            <p className="text-xs text-slate-500">
              Calculate how many points you earn on your monthly household grocery budget.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md">
            Rate: {pointsPerUnit} pts / {formatPKR(spendUnit)}
          </span>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4 text-sm">
            <label htmlFor="loyalty-spend-input" className="font-medium text-slate-700">
              Estimated Monthly Spend (PKR)
            </label>
            <input
              id="loyalty-spend-input"
              type="number"
              min={0}
              step={500}
              value={monthlySpend}
              onChange={(e) => setMonthlySpend(Math.max(0, Number(e.target.value) || 0))}
              className="w-36 px-3 py-1.5 text-right font-mono font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>
          <input
            type="range"
            min={0}
            max={100000}
            step={500}
            value={Math.min(100000, monthlySpend)}
            onChange={(e) => setMonthlySpend(Number(e.target.value))}
            aria-label="Monthly grocery spend slider"
            className="w-full accent-[#15803D]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-4 bg-[#F2F9F3] border border-emerald-200 rounded-xl">
            <div className="text-xs font-medium text-slate-600">Points Earned</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D] mt-1">
              {estimatedPoints.toLocaleString('en-PK')} pts
            </div>
          </div>
          <div className="p-4 bg-[#F7F9F8] border border-slate-200 rounded-xl">
            <div className="text-xs font-medium text-slate-600">Redeemable Bill Value</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatPKR(estimatedDiscountPKR)}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#F7F9F8] border border-slate-200 rounded-2xl p-6 space-y-3.5">
        <h2 className="text-base font-bold text-slate-900">Check Your Balance</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          For customer privacy, mobile-linked loyalty balances are verified directly by our store counter
          via WhatsApp or in-person POS lookup.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href={`https://wa.me/${normalizePakistaniPhone(
              activeBusiness.whatsappNumber || '03001234567',
            )}?text=${encodeURIComponent(`Assalam-o-Alaikum, please check my loyalty points balance at ${activeBusiness.name}.`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 min-h-[42px] bg-[#15803D] text-white text-xs font-semibold rounded-lg hover:bg-[#166534]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Ask via WhatsApp
          </a>
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="px-4 min-h-[42px] bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => {
  const { activeBusiness } = useStore();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
          Our Story
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          About {activeBusiness.name}
        </h1>
      </div>
      <p className="text-base text-slate-600 leading-relaxed">{activeBusiness.description}</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4">
        <div className="p-5 bg-[#F7F9F8] border border-slate-200 rounded-2xl space-y-1.5">
          <div className="text-sm font-bold text-slate-900">Direct Farm Sourcing</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Daily produce and verified batch tracking for freshness.
          </p>
        </div>
        <div className="p-5 bg-[#F7F9F8] border border-slate-200 rounded-2xl space-y-1.5">
          <div className="text-sm font-bold text-slate-900">Transparent PKR Pricing</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Accurate weighted billing and printed receipts on every order.
          </p>
        </div>
        <div className="p-5 bg-[#F7F9F8] border border-slate-200 rounded-2xl space-y-1.5">
          <div className="text-sm font-bold text-slate-900">Neighborhood Trust</div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Serving {activeBusiness.city} with COD, digital wallets, and WhatsApp support.
          </p>
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { activeBusiness, isDemoPreviewOnly, notify } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedWhatsappText, setSubmittedWhatsappText] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || msg.trim().length < 3) {
      notify('Please enter your name (at least 2 characters) and your message.', 'error');
      return;
    }
    if (isDemoPreviewOnly) {
      notify('Store database is not initialized in Firestore yet. Use direct WhatsApp or phone below.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactInquiry({
        businessId: activeBusiness.id,
        name: name.trim(),
        phone: phone.trim(),
        message: msg.trim(),
      });
      setSubmittedWhatsappText(
        `Assalam-o-Alaikum ${activeBusiness.name}, my name is ${name.trim()}${
          phone.trim() ? ` (${phone.trim()})` : ''
        }. Inquiry: ${msg.trim()}`,
      );
      notify('Your inquiry has been saved for the store team.', 'success');
      setName('');
      setPhone('');
      setMsg('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send inquiry right now.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDirectUrl = `https://wa.me/${normalizePakistaniPhone(
    activeBusiness.whatsappNumber || '03001234567',
  )}?text=${encodeURIComponent(
    submittedWhatsappText || `Assalam-o-Alaikum ${activeBusiness.name}, I have a question.`,
  )}`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="space-y-4">
        <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800">
          Customer Desk
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Contact Us</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Have a question about bulk orders, delivery areas, or product availability? Reach out directly.
        </p>
        <div className="text-sm space-y-2 text-slate-700 pt-2">
          <div>
            <strong>Store:</strong> {activeBusiness.name}
          </div>
          <div>
            <strong>Address:</strong> {activeBusiness.address}, {activeBusiness.city}
          </div>
          <div>
            <strong>Phone:</strong> <span className="font-mono">{activeBusiness.phone}</span>
          </div>
          <div>
            <strong>WhatsApp:</strong> <span className="font-mono">{activeBusiness.whatsappNumber}</span>
          </div>
        </div>
        <a
          href={whatsappDirectUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 min-h-[42px] bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50"
        >
          <MessageCircle className="w-4 h-4 text-emerald-700" />
          Chat on WhatsApp
        </a>
      </div>

      <form onSubmit={handleSubmit} className="bg-[#F7F9F8] border border-slate-200 rounded-2xl p-6 space-y-4">
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your Name"
          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
        />
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Mobile Number (03XX-XXXXXXX)"
          className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-emerald-700"
        />
        <textarea
          rows={4}
          required
          minLength={3}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="How can we help?"
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] bg-emerald-800 text-white text-sm font-semibold rounded-lg hover:bg-emerald-900 disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Sending...' : 'Send Message'}
        </button>
        {submittedWhatsappText && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-2">
            <div>Inquiry saved to {activeBusiness.name}. Need an immediate reply?</div>
            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 underline"
            >
              Send this inquiry via WhatsApp
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </form>
    </div>
  );
};

export const LegalPage: React.FC<{ mode: 'privacy' | 'terms' }> = ({ mode }) => {
  const { activeBusiness } = useStore();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-5">
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
        {mode === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
      </h1>
      {mode === 'privacy' ? (
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p>
            {activeBusiness.name} collects your name, Pakistani mobile number, and delivery address
            solely to fulfill grocery orders, coordinate local dispatch, and manage requested
            customer Khata or loyalty accounts.
          </p>
          <p>
            Customer contact details and ledger records are strictly isolated per business tenant
            and accessible only to authorized store staff.
          </p>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p>
            All prices are listed in {activeBusiness.currency}. Orders paid via manual Bank Transfer,
            Easypaisa, or JazzCash remain Pending Verification until confirmed by store staff.
          </p>
          <p>
            Fresh produce weights and availability are confirmed at packing time. Perishable items
            may be returned or replaced at delivery if damaged.
          </p>
        </div>
      )}
    </div>
  );
};
