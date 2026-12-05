import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Power, Search, Sparkles, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  recordStockAdjustment,
  saveCategory,
  saveProductWithCost,
  toggleProductActive,
  uploadBusinessImage,
  type AdminDataset,
} from '../../services/firestoreService';
import type { Business, Category, GroceryUnit, Product, StockMovement } from '../../types/domain';
import { calculateInventoryValuation } from '../../utils/calculations';
import { formatKarachiDateTime, formatPKR, getKarachiDateISO, slugify } from '../../utils/formatters';
import { categoryFormSchema, productFormSchema, stockAdjustmentSchema } from '../../utils/validation';

interface CatalogInventorySectionProps {
  mode: 'products' | 'categories' | 'inventory';
  business: Business;
  dataset: AdminDataset;
  onRefresh: () => Promise<void>;
}

function generateEan13Barcode(): string {
  // 896 GS1 Pakistan prefix + 9 random digits + EAN-13 check digit
  const base = `896${Math.floor(100000000 + Math.random() * 900000000)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return `${base}${check}`;
}

export const CatalogInventorySection: React.FC<CatalogInventorySectionProps> = ({
  mode,
  business,
  dataset,
  onRefresh,
}) => {
  const { notify } = useStore();

  // Category state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catActive, setCatActive] = useState(true);
  const [catSaving, setCatSaving] = useState(false);

  // Product state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState(dataset.categories[0]?.id || '');
  const [brand, setBrand] = useState('');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [originalPrice, setOriginalPrice] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('0');
  const [unit, setUnit] = useState<GroceryUnit>('piece');
  const [stockQty, setStockQty] = useState('0');
  const [minStockLevel, setMinStockLevel] = useState('5');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [savingProd, setSavingProd] = useState(false);
  const [togglingProdId, setTogglingProdId] = useState<string | null>(null);

  // Catalog filters
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('');

  // Stock adjustment state
  const [adjProdId, setAdjProdId] = useState(dataset.products[0]?.id || '');
  const [adjType, setAdjType] = useState<StockMovement['type']>('received');
  const [adjQty, setAdjQty] = useState('1');
  const [adjReason, setAdjReason] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);
  const [moveProdFilter, setMoveProdFilter] = useState('');
  const [moveTypeFilter, setMoveTypeFilter] = useState('');

  const startEditCategory = (c: Category) => {
    setEditingCatId(c.id);
    setCatName(c.name);
    setCatDesc(c.description || '');
    setCatActive(c.isActive);
  };

  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatDesc('');
    setCatActive(true);
  };

  const startEditProduct = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setSku(p.sku);
    setBarcode(p.barcode || '');
    setCategoryId(p.categoryId);
    setBrand(p.brand || '');
    setSellingPrice(String(p.sellingPrice));
    setOriginalPrice(p.originalPrice ? String(p.originalPrice) : '');
    setPurchaseCost(String(dataset.productCosts[p.id]?.purchaseCost ?? 0));
    setUnit(p.unit);
    setStockQty(String(p.stockQty));
    setMinStockLevel(String(p.minStockLevel));
    setImageUrl(p.imageUrl || '');
    setDescription(p.description || '');
    setBatchNumber(p.batchNumber || '');
    setExpiryDate(p.expiryDate || '');
    setIsFeatured(Boolean(p.isFeatured));
    setIsBestSeller(Boolean(p.isBestSeller));
    setIsNewArrival(Boolean(p.isNewArrival));
  };

  const resetProductForm = () => {
    setEditingId(null);
    setName('');
    setSku('');
    setBarcode('');
    setBrand('');
    setSellingPrice('0');
    setOriginalPrice('');
    setPurchaseCost('0');
    setStockQty('0');
    setMinStockLevel('5');
    setImageUrl('');
    setDescription('');
    setBatchNumber('');
    setExpiryDate('');
    setIsFeatured(false);
    setIsBestSeller(false);
    setIsNewArrival(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await uploadBusinessImage(business.id, 'products', file);
      setImageUrl(url);
      notify('Image uploaded to Firebase Storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Storage upload failed.', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = dataset.categories.find((c) => c.id === categoryId) || dataset.categories[0];
    if (!cat) {
      notify('Create a category first before adding products.', 'error');
      return;
    }

    const parsed = productFormSchema.safeParse({
      name,
      sku,
      barcode,
      categoryId: cat.id,
      brand,
      sellingPrice,
      originalPrice: originalPrice ? Number(originalPrice) : undefined,
      purchaseCost,
      unit,
      stockQty,
      minStockLevel,
      imageUrl,
      description,
      batchNumber,
      expiryDate,
      isActive: true,
      isFeatured,
      isBestSeller,
      isNewArrival,
    });

    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check product fields.', 'error');
      return;
    }

    const v = parsed.data;
    const dupSku = dataset.products.find(
      (p) => p.id !== editingId && p.sku.trim().toLowerCase() === v.sku.toLowerCase(),
    );
    if (dupSku) {
      notify(`SKU "${v.sku}" is already used by ${dupSku.name}.`, 'error');
      return;
    }
    if (v.barcode) {
      const dupBarcode = dataset.products.find(
        (p) =>
          p.id !== editingId &&
          p.barcode &&
          p.barcode.trim().toLowerCase() === v.barcode.toLowerCase(),
      );
      if (dupBarcode) {
        notify(`Barcode "${v.barcode}" is already assigned to ${dupBarcode.name}.`, 'error');
        return;
      }
    }

    setSavingProd(true);
    try {
      await saveProductWithCost(
        business.id,
        {
          sku: v.sku,
          ...(v.barcode ? { barcode: v.barcode } : {}),
          name: v.name,
          categoryId: cat.id,
          categoryName: cat.name,
          ...(v.brand ? { brand: v.brand } : {}),
          sellingPrice: v.sellingPrice,
          ...(v.originalPrice !== undefined ? { originalPrice: v.originalPrice } : {}),
          unit: v.unit,
          stockQty: v.stockQty,
          minStockLevel: v.minStockLevel,
          ...(v.imageUrl ? { imageUrl: v.imageUrl } : {}),
          ...(v.description ? { description: v.description } : {}),
          ...(v.batchNumber ? { batchNumber: v.batchNumber } : {}),
          ...(v.expiryDate ? { expiryDate: v.expiryDate } : {}),
          isActive: editingId
            ? dataset.products.find((p) => p.id === editingId)?.isActive ?? true
            : true,
          isFeatured: v.isFeatured,
          isBestSeller: v.isBestSeller,
          isNewArrival: v.isNewArrival,
        },
        v.purchaseCost,
        '',
        editingId || undefined,
      );
      notify(editingId ? 'Product updated.' : 'Product created.', 'success');
      resetProductForm();
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save product.', 'error');
    } finally {
      setSavingProd(false);
    }
  };

  const handleToggleProdActive = async (p: Product) => {
    setTogglingProdId(p.id);
    try {
      await toggleProductActive(business.id, p.id, !p.isActive);
      notify(`${p.name} marked ${!p.isActive ? 'active' : 'inactive'}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update product status.', 'error');
    } finally {
      setTogglingProdId(null);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = categoryFormSchema.safeParse({ name: catName, description: catDesc });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check category details.', 'error');
      return;
    }
    setCatSaving(true);
    try {
      const existing = editingCatId ? dataset.categories.find((c) => c.id === editingCatId) : undefined;
      await saveCategory(
        business.id,
        {
          name: parsed.data.name,
          slug: slugify(parsed.data.name) || `cat-${Date.now()}`,
          description: parsed.data.description,
          sortOrder: existing?.sortOrder ?? dataset.categories.length + 1,
          isActive: editingCatId ? catActive : true,
        },
        editingCatId || undefined,
      );
      resetCategoryForm();
      notify(editingCatId ? 'Category updated.' : 'Category added.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save category.', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleToggleCategoryActive = async (c: Category) => {
    try {
      await saveCategory(
        business.id,
        {
          name: c.name,
          slug: c.slug,
          description: c.description || '',
          sortOrder: c.sortOrder,
          isActive: !c.isActive,
        },
        c.id,
      );
      notify(`${c.name} marked ${!c.isActive ? 'active' : 'inactive'}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update category.', 'error');
    }
  };

  const handleStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = adjProdId || dataset.products[0]?.id || '';
    const parsed = stockAdjustmentSchema.safeParse({
      productId: targetId,
      type: adjType,
      quantity: adjQty,
      reason: adjReason,
    });
    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check stock adjustment fields.', 'error');
      return;
    }
    const rawQty = parsed.data.quantity;
    if ((adjType === 'received' || adjType === 'returned') && rawQty < 0) {
      notify(`"${adjType}" stock movements require a positive quantity.`, 'error');
      return;
    }
    const delta =
      adjType === 'damaged' || adjType === 'sold' ? -Math.abs(rawQty) : rawQty;

    setAdjSaving(true);
    try {
      await recordStockAdjustment({
        businessId: business.id,
        productId: targetId,
        type: adjType,
        quantityDelta: delta,
        reason: parsed.data.reason,
      });
      setAdjReason('');
      setAdjQty('1');
      notify('Stock ledger updated.', 'success');
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Stock adjustment failed.', 'error');
    } finally {
      setAdjSaving(false);
    }
  };

  const inventoryStats = useMemo(
    () => calculateInventoryValuation(dataset.products, dataset.productCosts, getKarachiDateISO()),
    [dataset.products, dataset.productCosts],
  );

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return dataset.products.filter((p) => {
      if (prodCatFilter && p.categoryId !== prodCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [dataset.products, prodSearch, prodCatFilter]);

  const filteredMovements = useMemo(() => {
    return dataset.stockMovements.filter((m) => {
      if (moveProdFilter && m.productId !== moveProdFilter) return false;
      if (moveTypeFilter && m.type !== moveTypeFilter) return false;
      return true;
    });
  }, [dataset.stockMovements, moveProdFilter, moveTypeFilter]);

  if (mode === 'categories') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
          {editingCatId && (
            <button
              type="button"
              onClick={resetCategoryForm}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            >
              Cancel Edit
            </button>
          )}
        </div>
        <form
          onSubmit={handleSaveCategory}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category Name *</label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Spices & Masalas"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short aisle summary"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={catSaving}
            className="px-4 py-2.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
          >
            {catSaving ? 'Saving...' : editingCatId ? 'Update Category' : 'Add Category'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Name</th>
                <th className="py-3 px-4 font-semibold">Slug</th>
                <th className="py-3 px-4 font-semibold">Description</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Products</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.categories.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                  <td className="py-3 px-4 font-mono text-slate-500">{c.slug}</td>
                  <td className="py-3 px-4 text-slate-600">{c.description}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => void handleToggleCategoryActive(c)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                        c.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {dataset.products.filter((p) => p.categoryId === c.id).length}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => startEditCategory(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-100"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (mode === 'inventory') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Inventory Valuation & Stock Ledger</h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Cost Valuation</div>
            <div className="text-lg font-bold font-mono tabular-nums mt-1">{formatPKR(inventoryStats.costValue)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Retail Valuation</div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {formatPKR(inventoryStats.retailValue)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Low Stock</div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">{inventoryStats.lowStock}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Out of Stock</div>
            <div className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">{inventoryStats.outOfStock}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Expired Batches</div>
            <div className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">{inventoryStats.expired}</div>
          </div>
        </div>

        <form onSubmit={handleStockAdjust} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Record Stock Movement (Ledger Audited)</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={adjProdId || dataset.products[0]?.id || ''}
              onChange={(e) => setAdjProdId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {dataset.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty} {p.unit})
                </option>
              ))}
            </select>
            <select
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as StockMovement['type'])}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="received">Stock Received (+)</option>
              <option value="returned">Customer Return (+)</option>
              <option value="damaged">Damaged / Spoiled (-)</option>
              <option value="adjustment">Manual Adjustment (+/-)</option>
            </select>
            <input
              type="number"
              step="0.1"
              value={adjQty}
              onChange={(e) => setAdjQty(e.target.value)}
              placeholder={adjType === 'adjustment' ? 'Signed Qty (e.g. -2 or +5)' : 'Positive Qty'}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="text"
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Reason (e.g. Damaged pack / Physical count)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={adjSaving}
            className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
          >
            {adjSaving ? 'Recording...' : 'Submit Stock Movement'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Stock Movement Ledger</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={moveProdFilter}
                onChange={(e) => setMoveProdFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Products</option>
                {dataset.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={moveTypeFilter}
                onChange={(e) => setMoveTypeFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Types</option>
                <option value="received">Received</option>
                <option value="sold">Sold</option>
                <option value="returned">Returned</option>
                <option value="damaged">Damaged</option>
                <option value="adjustment">Adjustment</option>
              </select>
            </div>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Time</th>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold text-right">Delta</th>
                <th className="py-3 px-4 font-semibold text-right">Balance</th>
                <th className="py-3 px-4 font-semibold">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMovements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 text-slate-500">{formatKarachiDateTime(m.createdAt)}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{m.productName}</td>
                  <td className="py-2.5 px-4 capitalize">{m.type}</td>
                  <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {m.previousQty} → {m.newQty}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products Catalog</h1>
          <p className="text-xs text-slate-500">Manage SKUs, barcodes, wholesale purchase costs, and storefront pricing</p>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetProductForm}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <form onSubmit={handleSaveProduct} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Product Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">SKU *</label>
            <input
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Barcode</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="EAN-13 / UPC"
                className="flex-1 min-w-0 px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <button
                type="button"
                title="Generate EAN-13 Barcode"
                onClick={() => setBarcode(generateEan13Barcode())}
                className="px-2.5 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Category *</label>
            <select
              value={categoryId || dataset.categories[0]?.id || ''}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {dataset.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Selling Price (PKR) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Original Price (Strike-through)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Wholesale Cost (Private) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={purchaseCost}
              onChange={(e) => setPurchaseCost(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Unit *</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as GroceryUnit)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {(['kg', 'gram', 'litre', 'ml', 'packet', 'dozen', 'piece'] as GroceryUnit[]).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Stock Qty *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Min Stock Level *</label>
            <input
              type="number"
              min="0"
              required
              value={minStockLevel}
              onChange={(e) => setMinStockLevel(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Brand</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Batch / Expiry Date</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Batch"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-1/2 px-2 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Image URL or Firebase Storage Upload</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/src/assets/images/... or https://..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 cursor-pointer hover:bg-slate-100 whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImg ? 'Uploading...' : 'Upload'}
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
              Featured
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} />
              Best Seller
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} />
              New Arrival
            </label>
          </div>
          <button
            type="submit"
            disabled={savingProd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
          >
            <Plus className="w-3.5 h-3.5" />
            {savingProd ? 'Saving...' : editingId ? 'Update Product' : 'Create Product'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
              placeholder="Search products by name, SKU, or barcode..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={prodCatFilter}
            onChange={(e) => setProdCatFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Categories</option>
            {dataset.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">SKU / Barcode</th>
              <th className="py-3 px-4 font-semibold">Product</th>
              <th className="py-3 px-4 font-semibold">Category</th>
              <th className="py-3 px-4 font-semibold text-right">Cost</th>
              <th className="py-3 px-4 font-semibold text-right">Price</th>
              <th className="py-3 px-4 font-semibold text-right">Stock</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredProducts.map((p) => (
              <tr key={p.id} className={`hover:bg-slate-50/70 ${!p.isActive ? 'opacity-60' : ''}`}>
                <td className="py-3 px-4 font-mono text-slate-500">
                  <div>{p.sku}</div>
                  {p.barcode && <div className="text-[11px] text-slate-400">{p.barcode}</div>}
                </td>
                <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                <td className="py-3 px-4 text-slate-600">{p.categoryName}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                  {formatPKR(dataset.productCosts[p.id]?.purchaseCost ?? 0)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                  {formatPKR(p.sellingPrice)} / {p.unit}
                </td>
                <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${p.stockQty <= p.minStockLevel ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {p.stockQty}
                </td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    disabled={togglingProdId === p.id}
                    onClick={() => void handleToggleProdActive(p)}
                    className={`inline-flex items-center gap-1 px-2 py-1 border rounded ${
                      p.isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {p.isActive ? 'Active' : 'Inactive'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditProduct(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-100"
                  >
                    <Edit2 className="w-3 h-3" />
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
