import React, { useMemo, useRef, useState } from 'react';
import { Camera, Minus, Plus, Printer, ScanBarcode, Search, Trash2, UserPlus } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { completePosSale, createCustomer, type AdminDataset } from '../../services/firestoreService';
import type { Business, Invoice, Product, SalePaymentMethod } from '../../types/domain';
import { calculatePosTotals, resolveAndValidatePosPayments, roundPKR } from '../../utils/calculations';
import { formatPKR } from '../../utils/formatters';
import { InvoiceModal } from '../shared/InvoiceModal';

interface PosSectionProps {
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

interface PosCartLine {
  product: Product;
  quantity: number;
  unitPrice: number;
}

export const PosSection: React.FC<PosSectionProps> = ({ business, dataset, onRefresh }) => {
  const { notify } = useStore();
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<SalePaymentMethod>('cash');
  const [paidCash, setPaidCash] = useState<number>(0);
  const [paidBank, setPaidBank] = useState<number>(0);
  const [paidWallet, setPaidWallet] = useState<number>(0);
  const [walletChannel, setWalletChannel] = useState<'easypaisa' | 'jazzcash'>('easypaisa');
  const [creditAmount, setCreditAmount] = useState<number>(0);
  const [cashTendered, setCashTendered] = useState<string>('');
  const [redeemPoints, setRedeemPoints] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);

  // Quick customer modal
  const [showNewCust, setShowNewCust] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  // Camera barcode scan support
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dataset.products.filter((p) => p.isActive).slice(0, 12);
    return dataset.products.filter(
      (p) =>
        p.isActive &&
        (p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)),
    );
  }, [dataset.products, search]);

  const addProductToPos = (product: Product) => {
    if (product.stockQty <= 0) {
      notify(`${product.name} is out of stock.`, 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const nextQty = Number((prev[idx].quantity + 1).toFixed(3));
        if (nextQty > product.stockQty) {
          notify(`Max available stock for ${product.name} is ${product.stockQty}.`, 'error');
          return prev;
        }
        return prev.map((item, i) => (i === idx ? { ...item, quantity: nextQty } : item));
      }
      return [...prev, { product, quantity: 1, unitPrice: product.sellingPrice }];
    });
  };

  const lookupAndAddBarcode = () => {
    const queryCode = search.trim().toLowerCase();
    if (!queryCode) return;
    const exact = dataset.products.find(
      (p) =>
        p.isActive &&
        ((p.barcode && p.barcode.trim().toLowerCase() === queryCode) ||
          p.sku.trim().toLowerCase() === queryCode),
    );
    if (exact) {
      addProductToPos(exact);
      setSearch('');
      notify(`Added ${exact.name}`, 'success');
    } else {
      notify(`No active product matches SKU/barcode "${search.trim()}".`, 'info');
    }
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      lookupAndAddBarcode();
    }
  };

  const startCameraScan = async () => {
    if (!('BarcodeDetector' in window)) {
      notify('Camera BarcodeDetector is not supported in this browser. Use USB scanner or search box.', 'info');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setScanning(true);
      setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          // @ts-expect-error BarcodeDetector experimental browser API
          const detector = new window.BarcodeDetector();
          const tick = async () => {
            if (!videoRef.current || !videoRef.current.srcObject) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0) {
                const raw = codes[0].rawValue;
                const matched = dataset.products.find((p) => p.barcode === raw || p.sku === raw);
                if (matched) {
                  addProductToPos(matched);
                  notify(`Scanned ${matched.name}`, 'success');
                } else {
                  setSearch(raw);
                }
                stream.getTracks().forEach((t) => t.stop());
                setScanning(false);
                return;
              }
            } catch {
              // ignore frame errors
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      }, 100);
    } catch {
      notify('Unable to access camera. Check browser permissions.', 'error');
    }
  };

  const selectedCustomer = dataset.customers.find((c) => c.id === selectedCustomerId);

  const totals = useMemo(
    () =>
      calculatePosTotals({
        items: cart.map((c) => ({ quantity: c.quantity, unitPrice: c.unitPrice })),
        discountAmount,
        redeemPointsRequested: redeemPoints,
        availableLoyaltyPoints: selectedCustomer?.loyaltyPoints ?? 0,
        hasCustomer: Boolean(selectedCustomer),
        taxRatePercent: business.taxRatePercent ?? 0,
        loyaltySpendUnit: business.loyaltySpendUnit ?? 0,
        loyaltyPointsPerUnit: business.loyaltyPointsPerUnit ?? 0,
      }),
    [cart, discountAmount, redeemPoints, selectedCustomer, business],
  );

  const { subtotal, effectiveDiscount, actualPointsRedeemed, taxAmount, grandTotal } = totals;
  const taxRate = business.taxRatePercent ?? 0;

  const parsedCashTendered = cashTendered.trim() ? Number(cashTendered) : undefined;

  const resolvedPayments = useMemo(() => {
    if (paymentMethod === 'cash') return { cash: grandTotal, bank: 0, wallet: 0, credit: 0 };
    if (paymentMethod === 'bank_transfer') return { cash: 0, bank: grandTotal, wallet: 0, credit: 0 };
    if (paymentMethod === 'easypaisa' || paymentMethod === 'jazzcash')
      return { cash: 0, bank: 0, wallet: grandTotal, credit: 0 };
    if (paymentMethod === 'credit') return { cash: 0, bank: 0, wallet: 0, credit: grandTotal };
    return { cash: paidCash, bank: paidBank, wallet: paidWallet, credit: creditAmount };
  }, [paymentMethod, grandTotal, paidCash, paidBank, paidWallet, creditAmount]);

  const changeDuePreview =
    paymentMethod === 'cash' && parsedCashTendered !== undefined && Number.isFinite(parsedCashTendered)
      ? roundPKR(parsedCashTendered - grandTotal)
      : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) {
      notify('Add products to the POS bill first.', 'error');
      return;
    }

    let validatedPayment;
    try {
      validatedPayment = resolveAndValidatePosPayments({
        paymentMethod,
        grandTotal,
        paidCash: resolvedPayments.cash,
        paidBank: resolvedPayments.bank,
        paidWallet: resolvedPayments.wallet,
        creditAmount: resolvedPayments.credit,
        cashTendered: paymentMethod === 'cash' ? parsedCashTendered : undefined,
        hasCustomer: Boolean(selectedCustomerId),
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid POS payment details.', 'error');
      return;
    }

    if (redeemPoints > 0 && (!selectedCustomer || redeemPoints > selectedCustomer.loyaltyPoints)) {
      notify('Redeemed loyalty points exceed customer available balance.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const { saleId, invoiceNumber } = await completePosSale({
        businessId: business.id,
        customerId: selectedCustomerId || undefined,
        customerName: selectedCustomer?.name || 'Walk-in Customer',
        customerPhone: selectedCustomer?.phone,
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
        })),
        discountAmount: effectiveDiscount,
        taxAmount,
        paidCash: validatedPayment.paidCash,
        paidBank: validatedPayment.paidBank,
        paidWallet: validatedPayment.paidWallet,
        walletChannel:
          paymentMethod === 'easypaisa'
            ? 'easypaisa'
            : paymentMethod === 'jazzcash'
              ? 'jazzcash'
              : walletChannel,
        creditAmount: validatedPayment.creditAmount,
        paymentMethod,
        cashTendered:
          paymentMethod === 'cash' && parsedCashTendered && parsedCashTendered > 0
            ? roundPKR(parsedCashTendered)
            : undefined,
        changeReturned: validatedPayment.changeReturned,
        loyaltySpendUnit: business.loyaltySpendUnit,
        loyaltyPointsPerUnit: business.loyaltyPointsPerUnit,
        loyaltyPointsRedeemed: actualPointsRedeemed,
      });

      setActiveInvoice({
        id: saleId,
        businessId: business.id,
        invoiceNumber,
        saleId,
        customerName: selectedCustomer?.name || 'Walk-in Customer',
        customerPhone: selectedCustomer?.phone,
        subtotal,
        discountAmount: effectiveDiscount,
        taxAmount,
        totalAmount: grandTotal,
        amountPaid: validatedPayment.amountPaid,
        remainingBalance: validatedPayment.creditAmount,
        ...(paymentMethod === 'cash' && parsedCashTendered && parsedCashTendered > 0
          ? {
              cashTendered: roundPKR(parsedCashTendered),
              changeReturned: validatedPayment.changeReturned,
            }
          : {}),
        paymentMethod,
        items: cart.map((c) => ({
          productId: c.product.id,
          name: c.product.name,
          unit: c.product.unit,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
          lineTotal: Number((c.quantity * c.unitPrice).toFixed(2)),
        })),
        createdAt: new Date(),
      });

      setCart([]);
      setDiscountAmount(0);
      setRedeemPoints(0);
      setPaidCash(0);
      setPaidBank(0);
      setPaidWallet(0);
      setCreditAmount(0);
      setCashTendered('');
      notify(`Invoice ${invoiceNumber} completed.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'POS sale failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) return;
    try {
      const id = await createCustomer(business.id, {
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        city: business.city,
      });
      setNewCustName('');
      setNewCustPhone('');
      setShowNewCust(false);
      await onRefresh();
      setSelectedCustomerId(id);
      notify('Customer added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create customer.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Point of Sale (POS)</h1>
          <p className="text-xs text-slate-500">
            Atomic stock deduction, weighted items, split payments, and instant receipt printing
          </p>
        </div>
        <button
          type="button"
          onClick={startCameraScan}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
        >
          <Camera className="w-4 h-4 text-emerald-700" />
          Scan Barcode (Camera)
        </button>
      </div>

      {scanning && (
        <div className="bg-slate-900 rounded-xl p-4 flex items-center justify-between gap-4">
          <video ref={videoRef} className="w-48 h-32 rounded-lg object-cover bg-black" muted />
          <button
            type="button"
            onClick={() => {
              const stream = videoRef.current?.srcObject as MediaStream | null;
              stream?.getTracks().forEach((t) => t.stop());
              setScanning(false);
            }}
            className="px-3 py-2 bg-white text-slate-900 text-xs font-semibold rounded-lg"
          >
            Stop Camera
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Picker */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Scan barcode or search product by name / SKU..."
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={lookupAndAddBarcode}
              disabled={!search.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-45 shrink-0"
            >
              <ScanBarcode className="w-4 h-4 text-emerald-700" />
              Add Code
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={p.stockQty <= 0}
                onClick={() => addProductToPos(p)}
                className="text-left p-3 border border-slate-200 rounded-xl hover:border-emerald-600 hover:bg-emerald-50/40 disabled:opacity-45 transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    {p.sku}
                    {p.barcode ? ` · ${p.barcode}` : ''}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">
                    {p.name}
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-1 pt-1 border-t border-slate-100">
                  <span className="text-sm font-bold text-emerald-700 font-mono tabular-nums">
                    {formatPKR(p.sellingPrice)}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {p.stockQty} {p.unit}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Current Bill */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                setRedeemPoints(0);
              }}
              aria-label="Select Customer"
              className="flex-1 min-w-0 truncate px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Walk-in Customer</option>
              {dataset.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone}) — Khata: {formatPKR(c.outstandingBalance)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewCust((v) => !v)}
              title="Add Customer"
              className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50 shrink-0"
            >
              <UserPlus className="w-4 h-4 text-slate-700" />
            </button>
          </div>

          {showNewCust && (
            <form onSubmit={handleQuickCustomer} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Customer Name"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
                <input
                  type="tel"
                  required
                  placeholder="0300-1234567"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-md"
              >
                Save Customer
              </button>
            </form>
          )}

          {/* Cart Lines */}
          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto border-y border-slate-200">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Tap products or scan barcode to start billing.
              </div>
            ) : (
              cart.map((line) => (
                <div key={line.product.id} className="py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1 basis-36">
                    <div className="font-semibold text-slate-900 truncate">{line.product.name}</div>
                    <div className="text-slate-500 font-mono tabular-nums">
                      {formatPKR(line.unitPrice)} / {line.product.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((i) =>
                              i.product.id === line.product.id
                                ? { ...i, quantity: Number((i.quantity - (line.product.unit === 'kg' ? 0.25 : 1)).toFixed(3)) }
                                : i,
                            )
                            .filter((i) => i.quantity > 0),
                        )
                      }
                      className="p-1 border border-slate-200 rounded"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      step={line.product.unit === 'kg' || line.product.unit === 'litre' ? '0.1' : '1'}
                      min="0.1"
                      max={line.product.stockQty}
                      value={line.quantity}
                      onChange={(e) => {
                        const val = Math.min(line.product.stockQty, Math.max(0.01, Number(e.target.value) || 0));
                        setCart((prev) =>
                          prev.map((i) => (i.product.id === line.product.id ? { ...i, quantity: val } : i)),
                        );
                      }}
                      className="w-14 text-center py-1 border border-slate-200 rounded font-mono tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => addProductToPos(line.product)}
                      className="p-1 border border-slate-200 rounded"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="w-20 text-right font-mono tabular-nums font-semibold">
                    {formatPKR(line.quantity * line.unitPrice)}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((i) => i.product.id !== line.product.id))}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Discount & Loyalty */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Discount (PKR)</label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">
                Redeem Points {selectedCustomer ? `(Avail: ${selectedCustomer.loyaltyPoints})` : ''}
              </label>
              <input
                type="number"
                min={0}
                disabled={!selectedCustomer}
                max={selectedCustomer?.loyaltyPoints ?? 0}
                value={redeemPoints}
                onChange={(e) => setRedeemPoints(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="space-y-2 text-xs">
            <label className="block font-semibold text-slate-700">Payment Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'cash', label: 'Cash' },
                  { id: 'easypaisa', label: 'Easypaisa' },
                  { id: 'jazzcash', label: 'JazzCash' },
                  { id: 'bank_transfer', label: 'Bank' },
                  { id: 'credit', label: 'Credit (Khata)' },
                  { id: 'split', label: 'Split / Partial' },
                ] as { id: SalePaymentMethod; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`py-2 px-2 rounded-lg border font-semibold transition-colors ${
                    paymentMethod === m.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'cash' && grandTotal > 0 && (
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Cash Tendered (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    placeholder={String(grandTotal)}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Change Returned</label>
                  <div
                    className={`px-2 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums font-semibold ${
                      changeDuePreview < 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {parsedCashTendered !== undefined ? formatPKR(changeDuePreview) : 'Exact Cash'}
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'split' && (
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-[11px] text-slate-500">Cash Paid</label>
                  <input
                    type="number"
                    min={0}
                    value={paidCash}
                    onChange={(e) => setPaidCash(Number(e.target.value) || 0)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Bank Paid</label>
                  <input
                    type="number"
                    min={0}
                    value={paidBank}
                    onChange={(e) => setPaidBank(Number(e.target.value) || 0)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Wallet Paid</label>
                  <input
                    type="number"
                    min={0}
                    value={paidWallet}
                    onChange={(e) => setPaidWallet(Number(e.target.value) || 0)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">Khata Credit</label>
                  <input
                    type="number"
                    min={0}
                    value={creditAmount}
                    onChange={(e) => setCreditAmount(Number(e.target.value) || 0)}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div className="col-span-2 flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">Wallet Channel:</span>
                  <select
                    value={walletChannel}
                    onChange={(e) => setWalletChannel(e.target.value as 'easypaisa' | 'jazzcash')}
                    className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                  >
                    <option value="easypaisa">Easypaisa</option>
                    <option value="jazzcash">JazzCash</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-1 text-sm">
            <div className="flex justify-between text-slate-600 text-xs">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatPKR(subtotal)}</span>
            </div>
            {effectiveDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 text-xs">
                <span>Discount & Loyalty Applied</span>
                <span className="font-mono tabular-nums">-{formatPKR(effectiveDiscount)}</span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-slate-600 text-xs">
                <span>Tax ({taxRate}%)</span>
                <span className="font-mono tabular-nums">{formatPKR(taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatPKR(grandTotal)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || cart.length === 0}
            onClick={handleCheckout}
            className="w-full py-3 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4" />
            {submitting ? 'Completing Sale...' : 'Complete Sale & Print Invoice'}
          </button>
        </div>
      </div>

      <InvoiceModal
        invoice={activeInvoice}
        business={business}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
};
