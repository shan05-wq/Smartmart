import React, { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from './ProductCard';

export const CatalogPage: React.FC = () => {
  const { categories, products, routePath } = useStore();

  const priceCeiling = useMemo(
    () =>
      Math.max(
        10000,
        ...products.map((p) => Math.ceil((p.sellingPrice || 0) / 500) * 500),
      ),
    [products],
  );

  const initialParams = new URLSearchParams(routePath.split('?')[1] || '');
  const initialSortParam = initialParams.get('sort');
  const [search, setSearch] = useState(initialParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(initialParams.get('category') || 'all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number>(priceCeiling);
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>(
    initialSortParam === 'price_asc' || initialSortParam === 'price_desc' ? initialSortParam : 'popular',
  );
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const pageSize = 9;

  useEffect(() => {
    const params = new URLSearchParams(routePath.split('?')[1] || '');
    setSearch(params.get('q') || '');
    setSelectedCategory(params.get('category') || 'all');
    const sortParam = params.get('sort');
    if (sortParam === 'popular' || sortParam === 'price_asc' || sortParam === 'price_desc') {
      setSortBy(sortParam);
    }
    setPage(1);
  }, [routePath]);

  useEffect(() => {
    setMaxPrice((prev) =>
      prev < priceCeiling && prev === 10000 ? priceCeiling : Math.min(prev, priceCeiling) || priceCeiling,
    );
  }, [priceCeiling]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    return Array.from(set).sort();
  }, [products]);

  const activeFilterCount =
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedBrand !== 'all' ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (maxPrice < priceCeiling ? 1 : 0);

  const resetAllFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setSelectedBrand('all');
    setInStockOnly(false);
    setMaxPrice(priceCeiling);
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) return false;
      if (inStockOnly && p.stockQty <= 0) return false;
      if (p.sellingPrice > maxPrice) return false;
      if (q) {
        const hay = `${p.name} ${p.categoryName} ${p.brand || ''} ${p.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    return [...list].sort((a, b) => (b.popularityScore ?? 0) - (a.popularityScore ?? 0));
  }, [products, search, selectedCategory, selectedBrand, inStockOnly, maxPrice, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800 mb-1">
            Online Storefront
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Grocery Catalog
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Showing{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">{filtered.length}</span>{' '}
            {filtered.length === 1 ? 'product' : 'products'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search products or SKU..."
              className="w-full sm:w-64 min-h-[42px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center gap-2 px-3.5 min-h-[42px] text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {mobileFiltersOpen ? <X className="w-4 h-4" /> : <SlidersHorizontal className="w-4 h-4" />}
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort products"
              className="flex-1 sm:flex-initial min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="popular">Sort: Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside
          className={`${
            mobileFiltersOpen ? 'block' : 'hidden'
          } lg:block lg:col-span-3 lg:sticky lg:top-24 bg-[#F7F9F8] border border-slate-200 rounded-xl p-5 space-y-5`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Filter Products
            </h2>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
              Category
            </h3>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setPage(1);
                }}
                className={`w-full text-left px-3 min-h-[38px] text-sm rounded-lg transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-emerald-800 text-white font-medium'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 min-h-[38px] text-sm rounded-lg transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-emerald-800 text-white font-medium'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="brand-filter" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Brand
            </label>
            <select
              id="brand-filter"
              value={selectedBrand}
              onChange={(e) => {
                setSelectedBrand(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
              <span>Max Price</span>
              <span className="font-mono tabular-nums text-slate-900">Rs. {maxPrice.toLocaleString('en-PK')}</span>
            </div>
            <input
              type="range"
              min={100}
              max={priceCeiling}
              step={100}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(Number(e.target.value));
                setPage(1);
              }}
              className="w-full accent-emerald-800"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => {
                setInStockOnly(e.target.checked);
                setPage(1);
              }}
              className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            In stock only
          </label>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {paged.length === 0 ? (
            <div className="p-10 sm:p-12 text-center bg-[#F7F9F8] border border-slate-200 rounded-2xl space-y-3">
              <div className="text-base font-semibold text-slate-900">No matching products found</div>
              <p className="text-sm text-slate-500">Try clearing your search or price filters.</p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-4 min-h-[40px] text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {paged.map((prod) => (
                <ProductCard key={prod.id} product={prod} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3.5 min-h-[38px] text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3.5 min-h-[38px] text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
