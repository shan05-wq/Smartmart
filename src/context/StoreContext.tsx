import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  FALLBACK_DEMO_BUSINESS,
  FALLBACK_DEMO_CATEGORIES,
  FALLBACK_DEMO_PRODUCTS,
} from '../services/demoSeed';
import {
  fetchActiveBusinesses,
  fetchBusinessBySlug,
  fetchCategories,
  fetchOffers,
  fetchProducts,
  fetchReviews,
} from '../services/firestoreService';
import type { Business, CartItem, Category, Offer, Product, Review } from '../types/domain';

export interface ToastNotice {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  routePath: string;
  navigate: (path: string) => void;
  businesses: Business[];
  activeBusiness: Business;
  isDemoPreviewOnly: boolean;
  storeError: string | null;
  loadingStore: boolean;
  categories: Category[];
  products: Product[];
  offers: Offer[];
  reviews: Review[];
  refreshStorefront: (slugOverride?: string) => Promise<void>;
  selectBusinessById: (businessId: string) => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (product: Product, quantity?: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  toasts: ToastNotice[];
  notify: (message: string, type?: ToastNotice['type']) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function extractStoreSlug(pathname: string): string | null {
  const match = pathname.match(/^\/store\/([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [routePath, setRoutePath] = useState<string>(
    () => `${window.location.pathname || '/'}${window.location.search || ''}`,
  );
  const [businesses, setBusinesses] = useState<Business[]>([FALLBACK_DEMO_BUSINESS]);
  const [activeBusiness, setActiveBusiness] = useState<Business>(FALLBACK_DEMO_BUSINESS);
  const [isDemoPreviewOnly, setIsDemoPreviewOnly] = useState<boolean>(true);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [loadingStore, setLoadingStore] = useState<boolean>(true);
  const [categories, setCategories] = useState<Category[]>(FALLBACK_DEMO_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(FALLBACK_DEMO_PRODUCTS);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const notify = useCallback((message: string, type: ToastNotice['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((path: string) => {
    const current = `${window.location.pathname}${window.location.search || ''}`;
    if (current !== path) {
      window.history.pushState({}, '', path);
    }
    setRoutePath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoutePath(`${window.location.pathname || '/'}${window.location.search || ''}`);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadBusinessCatalog = useCallback(async (biz: Business, demoOnly: boolean) => {
    if (demoOnly) {
      setCategories(FALLBACK_DEMO_CATEGORIES);
      setProducts(FALLBACK_DEMO_PRODUCTS);
      setOffers([]);
      setReviews([]);
      return;
    }
    const [cats, prods, offs, revs] = await Promise.all([
      fetchCategories(biz.id, false),
      fetchProducts(biz.id, false),
      fetchOffers(biz.id, true),
      fetchReviews(biz.id),
    ]);
    setCategories(cats);
    setProducts(prods);
    setOffers(offs);
    setReviews(revs);
  }, []);

  const refreshStorefront = useCallback(
    async (slugOverride?: string) => {
      setLoadingStore(true);
      setStoreError(null);
      try {
        const slug = slugOverride ?? extractStoreSlug(window.location.pathname);
        const allBiz = await fetchActiveBusinesses();
        if (allBiz.length === 0) {
          setBusinesses([FALLBACK_DEMO_BUSINESS]);
          setActiveBusiness(FALLBACK_DEMO_BUSINESS);
          setIsDemoPreviewOnly(true);
          await loadBusinessCatalog(FALLBACK_DEMO_BUSINESS, true);
          return;
        }
        setBusinesses(allBiz);
        setIsDemoPreviewOnly(false);

        let chosen = allBiz[0];
        if (slug) {
          const matched = allBiz.find((b) => b.slug === slug) ?? (await fetchBusinessBySlug(slug));
          if (matched) chosen = matched;
        }
        setActiveBusiness(chosen);
        await loadBusinessCatalog(chosen, false);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load store records from Cloud Firestore.';
        setStoreError(msg);
        setIsDemoPreviewOnly(true);
        await loadBusinessCatalog(FALLBACK_DEMO_BUSINESS, true);
      } finally {
        setLoadingStore(false);
      }
    },
    [loadBusinessCatalog],
  );

  const selectBusinessById = useCallback(
    async (businessId: string) => {
      const target = businesses.find((b) => b.id === businessId);
      if (!target) return;
      setActiveBusiness(target);
      setCart([]);
      await loadBusinessCatalog(target, isDemoPreviewOnly);
    },
    [businesses, isDemoPreviewOnly, loadBusinessCatalog],
  );

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  const addToCart = useCallback(
    (product: Product, quantity = 1) => {
      if (product.stockQty <= 0) {
        notify(`${product.name} is currently out of stock.`, 'error');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        const nextQty = existing ? existing.quantity + quantity : quantity;
        if (nextQty > product.stockQty) {
          notify(`Only ${product.stockQty} ${product.unit} available in stock.`, 'error');
          return prev;
        }
        if (existing) {
          return prev.map((item) =>
            item.product.id === product.id ? { ...item, quantity: nextQty } : item,
          );
        }
        return [...prev, { product, quantity }];
      });
      notify(`Added ${product.name} to cart`, 'success');
    },
    [notify],
  );

  const updateCartQty = useCallback(
    (productId: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) => prev.filter((item) => item.product.id !== productId));
        return;
      }
      setCart((prev) =>
        prev.map((item) => {
          if (item.product.id !== productId) return item;
          if (quantity > item.product.stockQty) {
            notify(`Max available stock is ${item.product.stockQty} ${item.product.unit}.`, 'error');
            return item;
          }
          return { ...item, quantity };
        }),
      );
    },
    [notify],
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = Number(
    cart.reduce((acc, item) => acc + item.product.sellingPrice * item.quantity, 0).toFixed(2),
  );

  return (
    <StoreContext.Provider
      value={{
        routePath,
        navigate,
        businesses,
        activeBusiness,
        isDemoPreviewOnly,
        storeError,
        loadingStore,
        categories,
        products,
        offers,
        reviews,
        refreshStorefront,
        selectBusinessById,
        cart,
        cartCount,
        cartSubtotal,
        cartDrawerOpen,
        setCartDrawerOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
