/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CartDrawer } from './components/public/CartDrawer';
import { CatalogPage } from './components/public/CatalogPage';
import { CheckoutPage } from './components/public/CheckoutPage';
import { HomePage } from './components/public/HomePage';
import { ProductDetailPage } from './components/public/ProductDetailPage';
import { PublicLayout } from './components/public/PublicLayout';
import {
  AboutPage,
  ContactPage,
  LegalPage,
  LoyaltyPublicPage,
  OffersPage,
  OrderTrackingPage,
  StoreLocationPage,
} from './components/public/PublicPages';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';

const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold shadow-lg ${
            t.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : t.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

const AppRouter: React.FC = () => {
  const { routePath, businesses, activeBusiness, selectBusinessById } = useStore();
  const pathname = routePath.split('?')[0] || '/';

  useEffect(() => {
    const storeMatch = pathname.match(/^\/store\/([a-z0-9-]+)/i);
    if (storeMatch) {
      const targetSlug = storeMatch[1].toLowerCase();
      if (activeBusiness.slug !== targetSlug) {
        const matched = businesses.find((b) => b.slug === targetSlug);
        if (matched) {
          void selectBusinessById(matched.id);
        }
      }
    }
  }, [pathname, businesses, activeBusiness.slug, selectBusinessById]);

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <>
        <AdminDashboard />
        <ToastStack />
      </>
    );
  }

  let pageContent: React.ReactNode = <HomePage />;

  if (pathname === '/' || /^\/store\/[a-z0-9-]+\/?$/i.test(pathname)) {
    pageContent = <HomePage />;
  } else if (pathname === '/catalog') {
    pageContent = <CatalogPage />;
  } else if (pathname.startsWith('/product/')) {
    const productId = decodeURIComponent(pathname.replace('/product/', '').split('/')[0] || '');
    pageContent = <ProductDetailPage productId={productId} />;
  } else if (pathname === '/checkout') {
    pageContent = <CheckoutPage />;
  } else if (pathname === '/offers') {
    pageContent = <OffersPage />;
  } else if (pathname === '/track') {
    pageContent = <OrderTrackingPage />;
  } else if (pathname === '/location') {
    pageContent = <StoreLocationPage />;
  } else if (pathname === '/loyalty') {
    pageContent = <LoyaltyPublicPage />;
  } else if (pathname === '/about') {
    pageContent = <AboutPage />;
  } else if (pathname === '/contact') {
    pageContent = <ContactPage />;
  } else if (pathname === '/privacy') {
    pageContent = <LegalPage mode="privacy" />;
  } else if (pathname === '/terms') {
    pageContent = <LegalPage mode="terms" />;
  }

  return (
    <>
      <PublicLayout>{pageContent}</PublicLayout>
      <CartDrawer />
      <ToastStack />
    </>
  );
};

const MapsQuotaBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onQuota = () => setVisible(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  if (!visible) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Google Maps demo quota exceeded or key restricted. Interactive maps may pause until billing or a custom project key is attached.{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline text-amber-900"
            >
              Quota Troubleshooting Guide
            </a>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Dismiss Google Maps quota notice"
          className="p-1 rounded hover:bg-amber-100 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <MapsQuotaBanner />
          <AppRouter />
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
