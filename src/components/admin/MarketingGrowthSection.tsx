import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Gift, Printer, QrCode, Search, Sparkles, Tag } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  saveOffer,
  updateBusinessSettings,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, Offer } from '../../types/domain';
import {
  formatKarachiDateTime,
  formatPKR,
  getKarachiDateISO,
  normalizePakistaniPhone,
} from '../../utils/formatters';

interface MarketingGrowthSectionProps {
  mode: 'marketing' | 'qrcode' | 'poster' | 'loyalty';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

type PosterTemplateId = 'emerald' | 'editorial' | 'midnight';

export const MarketingGrowthSection: React.FC<MarketingGrowthSectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify, refreshStorefront } = useStore();
  const todayISO = getKarachiDateISO();

  // Offers state
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [startDate, setStartDate] = useState(todayISO);
  const [endDate, setEndDate] = useState(todayISO);
  const [featuredIds, setFeaturedIds] = useState<string[]>([]);
  const [savingOffer, setSavingOffer] = useState(false);

  // QR Code state
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://smartmart.pk';
  const [qrTarget, setQrTarget] = useState<'store' | 'catalog' | 'offers' | 'whatsapp' | 'review'>('store');
  const [customReviewUrl, setCustomReviewUrl] = useState(
    business.mapsReviewUrl || business.mapsUrl || '',
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const whatsappQrUrl = `https://wa.me/${normalizePakistaniPhone(
    business.whatsappNumber || '03001234567',
  )}?text=${encodeURIComponent(`Assalam-o-Alaikum ${business.name}, I scanned your store QR code to place an order.`)}`;

  const qrResolvedUrl =
    qrTarget === 'store'
      ? `${origin}/store/${business.slug}`
      : qrTarget === 'catalog'
        ? `${origin}/catalog`
        : qrTarget === 'offers'
          ? `${origin}/offers`
          : qrTarget === 'whatsapp'
            ? whatsappQrUrl
            : customReviewUrl || `${origin}/location`;

  useEffect(() => {
    if (mode !== 'qrcode') return;
    let active = true;
    QRCode.toDataURL(qrResolvedUrl, {
      width: 600,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [mode, qrResolvedUrl]);

  // Poster Generator state (1080 x 1920 WhatsApp Status)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplateId>('emerald');
  const [selectedProdId, setSelectedProdId] = useState(dataset.products[0]?.id || '');
  const [posterHeadline, setPosterHeadline] = useState('FRESH WEEKEND DEAL');
  const [posterTitle, setPosterTitle] = useState(
    dataset.products[0]?.name || 'Royal Super Kernel Basmati Rice',
  );
  const [posterOrigPrice, setPosterOrigPrice] = useState(
    String(dataset.products[0]?.originalPrice || dataset.products[0]?.sellingPrice || 2100),
  );
  const [posterSalePrice, setPosterSalePrice] = useState(
    String(dataset.products[0]?.sellingPrice || 1850),
  );
  const [posterUnit, setPosterUnit] = useState<string>(dataset.products[0]?.unit || 'packet');
  const [posterCustomImage, setPosterCustomImage] = useState<string>(
    dataset.products[0]?.imageUrl || '',
  );
  const [includePosterQr, setIncludePosterQr] = useState(true);
  const [posterQrUrl, setPosterQrUrl] = useState<string>('');

  useEffect(() => {
    return () => {
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (mode !== 'poster' || !includePosterQr) {
      setPosterQrUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(`${origin}/store/${business.slug}`, {
      width: 240,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setPosterQrUrl(url);
      })
      .catch(() => {
        if (active) setPosterQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [mode, includePosterQr, origin, business.slug]);

  useEffect(() => {
    if (mode !== 'poster') return;
    const prod = dataset.products.find((p) => p.id === selectedProdId);
    if (prod) {
      setPosterTitle(prod.name);
      setPosterOrigPrice(String(prod.originalPrice || Math.round(prod.sellingPrice * 1.12)));
      setPosterSalePrice(String(prod.sellingPrice));
      setPosterUnit(prod.unit);
      if (prod.imageUrl) {
        if (uploadedObjectUrlRef.current) {
          URL.revokeObjectURL(uploadedObjectUrlRef.current);
          uploadedObjectUrlRef.current = null;
        }
        setPosterCustomImage(prod.imageUrl);
      }
    }
  }, [selectedProdId, dataset.products, mode]);

  useEffect(() => {
    if (mode !== 'poster' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;

    const drawPoster = (prodImg?: HTMLImageElement | null, qrImg?: HTMLImageElement | null) => {
      ctx.clearRect(0, 0, W, H);

      const palettes: Record<
        PosterTemplateId,
        { bg: string; cardBg: string; accent: string; text: string; sub: string; badgeBg: string; badgeText: string }
      > = {
        emerald: {
          bg: '#064E3B',
          cardBg: '#FFFFFF',
          accent: '#EA580C',
          text: '#FFFFFF',
          sub: '#D1FAE5',
          badgeBg: '#EA580C',
          badgeText: '#FFFFFF',
        },
        editorial: {
          bg: '#FAFAF9',
          cardBg: '#FFFFFF',
          accent: '#047857',
          text: '#0F172A',
          sub: '#475569',
          badgeBg: '#047857',
          badgeText: '#FFFFFF',
        },
        midnight: {
          bg: '#0F172A',
          cardBg: '#1E293B',
          accent: '#F97316',
          text: '#F8FAFC',
          sub: '#94A3B8',
          badgeBg: '#F97316',
          badgeText: '#FFFFFF',
        },
      };

      const p = palettes[posterTemplate];
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, W, H);

      // Top Brand Header
      ctx.fillStyle = p.text;
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(business.name.toUpperCase(), W / 2, 130);

      ctx.fillStyle = p.sub;
      ctx.font = '600 28px sans-serif';
      ctx.fillText(`${business.city} · Same-Day Delivery & Store Pickup`, W / 2, 185);

      // Promo Pill
      ctx.fillStyle = p.badgeBg;
      const badgeW = 540;
      const badgeH = 74;
      ctx.beginPath();
      ctx.roundRect((W - badgeW) / 2, 235, badgeW, badgeH, 37);
      ctx.fill();

      ctx.fillStyle = p.badgeText;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(posterHeadline.toUpperCase().slice(0, 26), W / 2, 284);

      // Center Product Frame
      const cardX = 90;
      const cardY = 360;
      const cardW = 900;
      const cardH = 920;
      ctx.fillStyle = p.cardBg;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 36);
      ctx.fill();

      if (posterTemplate === 'editorial') {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 4;
        ctx.stroke();
      }

      if (prodImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cardX + 40, cardY + 40, cardW - 80, 620, 24);
        ctx.clip();
        const scale = Math.max((cardW - 80) / prodImg.width, 620 / prodImg.height);
        const drawW = prodImg.width * scale;
        const drawH = prodImg.height * scale;
        const dx = cardX + 40 + (cardW - 80 - drawW) / 2;
        const dy = cardY + 40 + (620 - drawH) / 2;
        ctx.drawImage(prodImg, dx, dy, drawW, drawH);
        ctx.restore();
      } else {
        ctx.fillStyle = posterTemplate === 'midnight' ? '#334155' : '#F1F5F9';
        ctx.beginPath();
        ctx.roundRect(cardX + 40, cardY + 40, cardW - 80, 620, 24);
        ctx.fill();
        ctx.fillStyle = p.sub;
        ctx.font = '600 32px sans-serif';
        ctx.fillText('Product Photo Preview', W / 2, cardY + 360);
      }

      // Dynamic SAVE X% pill on top-right of product photo
      const origNum = Number(posterOrigPrice) || 0;
      const saleNum = Number(posterSalePrice) || 0;
      if (origNum > saleNum && saleNum > 0) {
        const pct = Math.round(((origNum - saleNum) / origNum) * 100);
        if (pct > 0) {
          ctx.fillStyle = '#DC2626';
          ctx.beginPath();
          ctx.roundRect(cardX + cardW - 250, cardY + 62, 190, 64, 16);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 30px sans-serif';
          ctx.fillText(`SAVE ${pct}%`, cardX + cardW - 155, cardY + 104);
        }
      }

      // Product Name inside card
      ctx.fillStyle = posterTemplate === 'midnight' ? '#F8FAFC' : '#0F172A';
      ctx.font = 'bold 44px sans-serif';
      const titleLine = posterTitle.slice(0, 34);
      ctx.fillText(titleLine, W / 2, cardY + 745);

      ctx.fillStyle = posterTemplate === 'midnight' ? '#94A3B8' : '#64748B';
      ctx.font = '500 30px sans-serif';
      ctx.fillText(`Unit: per ${posterUnit}`, W / 2, cardY + 800);

      // Pricing Section
      if (origNum > saleNum) {
        ctx.fillStyle = p.sub;
        ctx.font = '600 40px monospace';
        const origText = `Was Rs. ${origNum.toLocaleString('en-PK')}`;
        ctx.fillText(origText, W / 2, 1380);
        const textWidth = ctx.measureText(origText).width;
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(W / 2 - textWidth / 2, 1367);
        ctx.lineTo(W / 2 + textWidth / 2, 1367);
        ctx.stroke();
      }

      ctx.fillStyle = p.accent;
      ctx.font = 'bold 104px monospace';
      ctx.fillText(`Rs. ${saleNum.toLocaleString('en-PK')}`, W / 2, 1500);

      // Footer Call to Action
      if (qrImg) {
        ctx.textAlign = 'left';
        ctx.fillStyle = p.text;
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(`WhatsApp: ${business.whatsappNumber || business.phone || '0300-1234567'}`, 90, 1665);

        ctx.fillStyle = p.sub;
        ctx.font = '500 26px sans-serif';
        ctx.fillText((business.address || `${business.city}, Pakistan`).slice(0, 42), 90, 1720);
        ctx.fillText(`Scan QR or visit /store/${business.slug}`, 90, 1770);

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(W - 280, 1595, 190, 190, 20);
        ctx.fill();
        ctx.drawImage(qrImg, W - 268, 1607, 166, 166);
        ctx.textAlign = 'center';
      } else {
        ctx.fillStyle = p.text;
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText(`Order on WhatsApp: ${business.whatsappNumber || business.phone || '0300-1234567'}`, W / 2, 1660);

        ctx.fillStyle = p.sub;
        ctx.font = '500 28px sans-serif';
        ctx.fillText(business.address || `${business.city}, Pakistan`, W / 2, 1720);
        ctx.fillText(`Shop online: /store/${business.slug}`, W / 2, 1775);
      }
    };

    const loadImage = (src: string): Promise<HTMLImageElement | null> =>
      new Promise((resolve) => {
        if (!src) {
          resolve(null);
          return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    let active = true;
    Promise.all([loadImage(posterCustomImage), loadImage(posterQrUrl)]).then(([prodImg, qrImg]) => {
      if (active) drawPoster(prodImg, qrImg);
    });
    return () => {
      active = false;
    };
  }, [
    mode,
    posterTemplate,
    posterHeadline,
    posterTitle,
    posterOrigPrice,
    posterSalePrice,
    posterUnit,
    posterCustomImage,
    posterQrUrl,
    business,
  ]);

  // Loyalty settings state
  const [spendUnit, setSpendUnit] = useState(String(business.loyaltySpendUnit ?? 5000));
  const [pointsPerUnit, setPointsPerUnit] = useState(String(business.loyaltyPointsPerUnit ?? 200));
  const [savingLoyalty, setSavingLoyalty] = useState(false);
  const [loyaltySearch, setLoyaltySearch] = useState('');

  const filteredLoyaltyCustomers = useMemo(() => {
    const q = loyaltySearch.trim().toLowerCase();
    if (!q) return dataset.customers;
    return dataset.customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
    );
  }, [dataset.customers, loyaltySearch]);

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) return;
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      notify('Discount value must be greater than zero.', 'error');
      return;
    }
    if (discountType === 'percentage' && val > 100) {
      notify('Percentage discount cannot exceed 100%.', 'error');
      return;
    }
    if (endDate < startDate) {
      notify('Offer end date must be on or after the start date.', 'error');
      return;
    }
    setSavingOffer(true);
    try {
      await saveOffer(
        business.id,
        {
          title: offerTitle.trim(),
          description: offerDesc.trim(),
          discountType,
          discountValue: Number(discountValue) || 0,
          startDate,
          endDate,
          featuredProductIds: featuredIds,
          isActive: true,
        },
        editingOffer?.id,
      );
      setEditingOffer(null);
      setOfferTitle('');
      setOfferDesc('');
      setFeaturedIds([]);
      notify('Promotional offer saved.', 'success');
      await onRefresh();
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save offer.', 'error');
    } finally {
      setSavingOffer(false);
    }
  };

  const handleToggleOffer = async (offer: Offer) => {
    try {
      await saveOffer(
        business.id,
        {
          title: offer.title,
          description: offer.description || '',
          discountType: offer.discountType,
          discountValue: offer.discountValue,
          startDate: offer.startDate,
          endDate: offer.endDate,
          featuredProductIds: offer.featuredProductIds || [],
          isActive: !offer.isActive,
        },
        offer.id,
      );
      notify(`Offer ${!offer.isActive ? 'activated' : 'paused'}.`, 'success');
      await onRefresh();
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to toggle offer.', 'error');
    }
  };

  const handleDownloadPoster = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${business.slug}-whatsapp-poster.png`;
    a.click();
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${business.slug}-qr-${qrTarget}.png`;
    a.click();
  };

  const handleSaveLoyaltyRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLoyalty(true);
    try {
      await updateBusinessSettings(business.id, {
        loyaltySpendUnit: Math.max(100, Number(spendUnit) || 5000),
        loyaltyPointsPerUnit: Math.max(1, Number(pointsPerUnit) || 200),
      });
      notify('Loyalty program rules updated.', 'success');
      await refreshStorefront();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update loyalty settings.', 'error');
    } finally {
      setSavingLoyalty(false);
    }
  };

  const handleCopyQrUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrResolvedUrl);
      notify('QR destination link copied to clipboard.', 'success');
    } catch {
      notify('Copy unavailable in this browser context.', 'error');
    }
  };

  if (mode === 'qrcode') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">QR Code Generator</h1>
          <p className="text-xs text-slate-500">
            Generate printable PNG QR codes &amp; counter standees for storefronts, WhatsApp ordering, and Google reviews
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-700" />
              Select Destination Link
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'store', label: 'Storefront Homepage' },
                  { id: 'catalog', label: 'Product Catalog' },
                  { id: 'offers', label: 'Active Offers Page' },
                  { id: 'whatsapp', label: 'Direct WhatsApp Order' },
                  { id: 'review', label: 'Google Review Link' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQrTarget(opt.id)}
                  className={`py-2.5 px-3 rounded-lg border font-semibold text-left ${
                    qrTarget === opt.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {qrTarget === 'review' && (
              <div>
                <label className="block text-slate-600 mb-1">Google Maps Review URL</label>
                <input
                  type="url"
                  value={customReviewUrl}
                  onChange={(e) => setCustomReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500">Encoded URL</span>
                <button
                  type="button"
                  onClick={() => void handleCopyQrUrl()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  <Copy className="w-3 h-3" />
                  Copy Link
                </button>
              </div>
              <div className="font-mono text-slate-900 break-all">{qrResolvedUrl}</div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!qrDataUrl}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                Download QR PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={!qrDataUrl}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 text-white font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                Print Counter Standee
              </button>
            </div>
          </div>

          <div
            id="printable-qr-standee"
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col items-center text-center space-y-4"
          >
            <div className="text-base font-bold text-slate-900">{business.name}</div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {qrTarget === 'whatsapp'
                ? 'Scan to Order on WhatsApp'
                : qrTarget === 'offers'
                  ? 'Scan for Weekly Deals'
                  : qrTarget === 'review'
                    ? 'Scan to Leave a Review'
                    : 'Scan to Shop Online'}
            </div>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Generated QR Code"
                className="w-64 h-64 border border-slate-200 rounded-xl p-2 bg-white"
              />
            ) : (
              <div className="w-64 h-64 bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-500">
                Generating QR...
              </div>
            )}
            <div className="text-xs text-slate-500 max-w-xs">
              {business.address || business.city} · WhatsApp: {business.whatsappNumber || '03001234567'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'poster') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">WhatsApp Status Poster Generator</h1>
            <p className="text-xs text-slate-500">
              1080 × 1920 vertical retail story canvas ready for WhatsApp Status & Instagram Stories
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadPoster}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
          >
            <Download className="w-4 h-4" />
            Download 1080×1920 PNG
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Template Style</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'emerald', label: 'Emerald Fresh' },
                    { id: 'editorial', label: 'Clean White' },
                    { id: 'midnight', label: 'Flash Deal Dark' },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setPosterTemplate(tpl.id)}
                    className={`py-2 px-3 rounded-lg border font-semibold ${
                      posterTemplate === tpl.id
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Load From Catalog Product</label>
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatPKR(p.sellingPrice)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-slate-600 mb-1">Promo Badge Headline</label>
                <input
                  type="text"
                  value={posterHeadline}
                  onChange={(e) => setPosterHeadline(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-600 mb-1">Product Display Title</label>
                <input
                  type="text"
                  value={posterTitle}
                  onChange={(e) => setPosterTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Original Price (PKR)</label>
                <input
                  type="number"
                  value={posterOrigPrice}
                  onChange={(e) => setPosterOrigPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Offer Price (PKR)</label>
                <input
                  type="number"
                  value={posterSalePrice}
                  onChange={(e) => setPosterSalePrice(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Unit</label>
                <input
                  type="text"
                  value={posterUnit}
                  onChange={(e) => setPosterUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Custom Image Upload</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (uploadedObjectUrlRef.current) {
                        URL.revokeObjectURL(uploadedObjectUrlRef.current);
                      }
                      const nextUrl = URL.createObjectURL(file);
                      uploadedObjectUrlRef.current = nextUrl;
                      setPosterCustomImage(nextUrl);
                    }
                  }}
                  className="w-full text-[11px]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={includePosterQr}
                onChange={(e) => setIncludePosterQr(e.target.checked)}
                className="w-4 h-4 text-emerald-700 rounded"
              />
              Include scannable store QR code on poster footer
            </label>
          </div>

          <div className="lg:col-span-6 bg-slate-100 border border-slate-200 rounded-xl p-4 flex justify-center">
            <canvas
              ref={canvasRef}
              width={1080}
              height={1920}
              className="w-full max-w-[320px] aspect-[9/16] rounded-xl shadow-md bg-white"
            />
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'loyalty') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Loyalty Program</h1>
          <p className="text-xs text-slate-500">
            Configure automatic points earned on POS purchases and inspect customer point balances
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveLoyaltyRules}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-700" />
              Earning Rule Configuration
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Spend Unit (PKR)</label>
                <input
                  type="number"
                  min="100"
                  value={spendUnit}
                  onChange={(e) => setSpendUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Points Awarded</label>
                <input
                  type="number"
                  min="1"
                  value={pointsPerUnit}
                  onChange={(e) => setPointsPerUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <p className="text-slate-500">
              Preview: Customer earns{' '}
              <strong className="text-slate-900">{pointsPerUnit} points</strong> for every{' '}
              <strong className="text-slate-900">{formatPKR(Number(spendUnit) || 0)}</strong> spent at POS.
            </p>
            <button
              type="submit"
              disabled={savingLoyalty}
              className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg"
            >
              {savingLoyalty ? 'Saving...' : 'Save Loyalty Rules'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Customer Point Balances</h2>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={loyaltySearch}
                  onChange={(e) => setLoyaltySearch(e.target.value)}
                  placeholder="Filter name or phone..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Customer</th>
                    <th className="py-2.5 px-3 font-semibold">Phone</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Total Spent</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Points Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLoyaltyCustomers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{c.phone}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatPKR(c.totalPurchases)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {c.loyaltyPoints} pts
                      </td>
                    </tr>
                  ))}
                  {filteredLoyaltyCustomers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No matching loyalty customer records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Recent Loyalty Points Ledger
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-4 font-semibold">Phone</th>
                <th className="py-2.5 px-4 font-semibold">Type</th>
                <th className="py-2.5 px-4 font-semibold text-right">Points</th>
                <th className="py-2.5 px-4 font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.loyaltyTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2.5 px-4 text-slate-500">{formatKarachiDateTime(tx.createdAt)}</td>
                  <td className="py-2.5 px-4 font-mono">{tx.customerPhone}</td>
                  <td className="py-2.5 px-4 capitalize font-semibold">{tx.type}</td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-bold ${
                      tx.type === 'earn' ? 'text-emerald-700' : 'text-orange-700'
                    }`}
                  >
                    {tx.type === 'earn' ? '+' : '-'}
                    {tx.points}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{tx.notes || '—'}</td>
                </tr>
              ))}
              {dataset.loyaltyTransactions.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No loyalty transactions recorded yet. Points award automatically when customers check out at POS.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Default: mode === 'marketing'
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Marketing & Offers</h1>
        <p className="text-xs text-slate-500">
          Create percentage or fixed-PKR seasonal promotions published directly to your customer Offers page
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveOffer}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-orange-600" />
            {editingOffer ? `Edit Offer: ${editingOffer.title}` : 'Create Promotional Campaign'}
          </h2>
          <input
            type="text"
            required
            placeholder="Campaign Title (e.g. Ramadan Ration Bundle)"
            value={offerTitle}
            onChange={(e) => setOfferTitle(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <textarea
            rows={2}
            placeholder="Short customer-facing offer summary"
            value={offerDesc}
            onChange={(e) => setOfferDesc(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed Amount (PKR)</option>
            </select>
            <input
              type="number"
              min="1"
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
            <div>
              <label className="block text-slate-500 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Featured Offer Products</label>
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
              {dataset.products.map((prod) => (
                <label key={prod.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featuredIds.includes(prod.id)}
                    onChange={(e) => {
                      setFeaturedIds((prev) =>
                        e.target.checked ? [...prev, prod.id] : prev.filter((id) => id !== prod.id),
                      );
                    }}
                  />
                  <span className="truncate">{prod.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingOffer}
              className="px-4 py-2 bg-emerald-700 text-white font-semibold rounded-lg"
            >
              {savingOffer ? 'Saving...' : editingOffer ? 'Update Offer' : 'Publish Offer'}
            </button>
            {editingOffer && (
              <button
                type="button"
                onClick={() => {
                  setEditingOffer(null);
                  setOfferTitle('');
                  setOfferDesc('');
                  setFeaturedIds([]);
                }}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {dataset.offers.map((offer) => (
            <div
              key={offer.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-orange-600" />
                  <span className="text-sm font-bold text-slate-900">{offer.title}</span>
                  <span className="text-xs font-mono font-semibold text-orange-700">
                    {offer.discountType === 'percentage'
                      ? `${offer.discountValue}% OFF`
                      : `${formatPKR(offer.discountValue)} OFF`}
                  </span>
                </div>
                {offer.description && <p className="text-xs text-slate-600">{offer.description}</p>}
                <div className="text-[11px] font-mono text-slate-400">
                  {offer.startDate} to {offer.endDate} · Status:{' '}
                  <strong className={offer.isActive ? 'text-emerald-700' : 'text-slate-500'}>
                    {offer.isActive ? 'Active' : 'Paused'}
                  </strong>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEditingOffer(offer);
                    setOfferTitle(offer.title);
                    setOfferDesc(offer.description || '');
                    setDiscountType(offer.discountType);
                    setDiscountValue(String(offer.discountValue));
                    setStartDate(offer.startDate);
                    setEndDate(offer.endDate);
                    setFeaturedIds(offer.featuredProductIds || []);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleOffer(offer)}
                  className={`px-3 py-1.5 rounded-lg font-semibold ${
                    offer.isActive
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-emerald-700 text-white'
                  }`}
                >
                  {offer.isActive ? 'Pause' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
          {dataset.offers.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              No promotional campaigns created yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
