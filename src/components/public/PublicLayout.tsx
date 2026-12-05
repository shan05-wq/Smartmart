import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  UserCheck,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { normalizePakistaniPhone } from '../../utils/formatters';

interface PublicLayoutProps {
  children: React.ReactNode;
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const {
    activeBusiness,
    isDemoPreviewOnly,
    routePath,
    navigate,
    cartCount,
    setCartDrawerOpen,
    businesses,
    categories,
    selectBusinessById,
  } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const catDropdownRef = useRef<HTMLDivElement | null>(null);

  const pathname = routePath.split('?')[0] || '/';

  useEffect(() => {
    setMobileMenuOpen(false);
    setCategoryMenuOpen(false);
  }, [routePath]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (catDropdownRef.current && !catDropdownRef.current.contains(e.target as Node)) {
        setCategoryMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCategoryMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Catalog', path: '/catalog' },
    { label: 'Offers', path: '/offers' },
    { label: 'Best Sellers', path: '/catalog?sort=popular' },
    { label: 'Loyalty', path: '/loyalty' },
    { label: 'Track Order', path: '/track' },
  ];

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    setCategoryMenuOpen(false);
    navigate(path);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = headerSearch.trim();
    navigate(`/catalog${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };

  const whatsappDirectUrl = `https://wa.me/${normalizePakistaniPhone(
    activeBusiness.whatsappNumber || '03001234567',
  )}?text=${encodeURIComponent(`Assalam-o-Alaikum ${activeBusiness.name}, I would like help with an order.`)}`;

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Emerald Announcement Strip */}
      <div className="bg-[#166534] text-emerald-50 text-xs py-2 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <p className="truncate font-medium">
            {activeBusiness.announcementText ||
              `Free Delivery on Orders Above Rs. ${(activeBusiness.freeDeliveryThreshold ?? 3000).toLocaleString('en-PK')} · ${activeBusiness.city}`}
            {isDemoPreviewOnly ? ' — Preview Mode (Sign in under Store Admin to initialize Firestore)' : ''}
          </p>
          <div className="hidden sm:flex items-center gap-5 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('/location')}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Store Location
            </button>
            <button
              type="button"
              onClick={() => handleNav('/contact')}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => handleNav('/admin')}
              className="text-emerald-100 hover:text-white font-semibold transition-colors whitespace-nowrap"
            >
              Store Admin
            </button>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-3 sm:gap-6">
          {/* Left: Logo & Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-2.5 text-left shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            {activeBusiness.logoUrl ? (
              <img
                src={activeBusiness.logoUrl}
                alt={activeBusiness.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain border border-slate-100"
              />
            ) : (
              <span className="w-9 h-9 rounded-lg bg-[#15803D] text-white text-sm font-bold inline-flex items-center justify-center shrink-0 shadow-xs">
                {activeBusiness.name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="leading-tight">
              <div className="text-base sm:text-lg font-bold tracking-tight text-[#15803D] font-display">
                {activeBusiness.name}
              </div>
              <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Fresh Food · Honest Value
              </div>
            </div>
          </button>

          {/* Center: Integrated Search Bar (Desktop) */}
          <form
            onSubmit={handleSearchSubmit}
            className="hidden md:flex flex-1 max-w-xl items-center bg-slate-50 border border-slate-200 rounded-full pl-4 pr-1 py-1 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#15803D] focus-within:border-[#15803D] transition-all"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="search"
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              placeholder="Search for basmati, mangoes, ghee, milk..."
              className="w-full px-3 py-1.5 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="px-5 min-h-[34px] bg-[#15803D] text-white text-xs font-semibold rounded-full hover:bg-[#166534] transition-colors shrink-0"
            >
              Search
            </button>
          </form>

          {/* Right: Location + Admin + Basket */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('/location')}
              className="hidden xl:flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left hover:bg-slate-50 transition-colors"
            >
              <MapPin className="w-4 h-4 text-[#15803D] shrink-0" />
              <div className="leading-tight">
                <div className="text-[10px] text-slate-400 font-medium">Deliver to</div>
                <div className="text-xs font-semibold text-slate-800">{activeBusiness.city}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleNav('/admin')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 min-h-[38px] text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <UserCheck className="w-4 h-4 text-slate-500" />
              <span>Admin</span>
            </button>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 sm:px-4 min-h-[40px] text-xs font-semibold text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Basket</span>
              <span className="font-mono tabular-nums bg-emerald-950/50 px-1.5 py-0.5 rounded text-[11px]">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Secondary Category & Navigation Strip (Desktop) */}
        <div className="hidden md:block border-t border-slate-100 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-11 flex items-center justify-between gap-6">
            <div className="flex items-center gap-6">
              <div ref={catDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setCategoryMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-[#F2F9F3] border border-emerald-200/80 rounded-lg hover:bg-emerald-50 transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>Shop by Category</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {categoryMenuOpen && (
                  <div className="absolute left-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-40">
                    <button
                      type="button"
                      onClick={() => handleNav('/catalog')}
                      className="w-full px-4 py-2 text-left text-xs font-semibold text-[#15803D] hover:bg-emerald-50"
                    >
                      All Grocery Aisles
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleNav(`/catalog?category=${encodeURIComponent(cat.id)}`)}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <nav className="flex items-center gap-6 text-[13px] font-medium text-slate-600">
                {navLinks.map((link) => {
                  const linkBase = link.path.split('?')[0];
                  const active =
                    (link.path === '/' && (pathname === '/' || pathname.startsWith('/store/'))) ||
                    (link.path !== '/' &&
                      !link.path.includes('?') &&
                      (pathname === linkBase || (linkBase === '/catalog' && pathname.startsWith('/product/'))));
                  return (
                    <button
                      key={link.path}
                      type="button"
                      onClick={() => handleNav(link.path)}
                      className={`whitespace-nowrap py-1 transition-colors ${
                        active ? 'text-[#15803D] font-semibold' : 'hover:text-[#15803D]'
                      }`}
                    >
                      {link.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <a
              href={whatsappDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:text-[#166534] whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Order Desk</span>
            </a>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-lg">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-1 py-1"
            >
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="search"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search products..."
                className="w-full px-2.5 py-1.5 text-sm bg-transparent focus:outline-none"
              />
              <button
                type="submit"
                className="px-3.5 min-h-[34px] bg-[#15803D] text-white text-xs font-semibold rounded-md shrink-0"
              >
                Go
              </button>
            </form>

            <div className="space-y-1">
              {navLinks.map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => handleNav(link.path)}
                  className="flex items-center justify-between w-full text-left px-3.5 min-h-[42px] text-sm font-medium rounded-lg text-slate-700 hover:bg-emerald-50 hover:text-[#15803D]"
                >
                  <span>{link.label}</span>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleNav('/location')}
                className="px-2 min-h-[42px] text-xs font-medium text-slate-700 bg-slate-50 rounded-lg"
              >
                Location
              </button>
              <button
                type="button"
                onClick={() => handleNav('/contact')}
                className="px-2 min-h-[42px] text-xs font-medium text-slate-700 bg-slate-50 rounded-lg"
              >
                Contact
              </button>
              <button
                type="button"
                onClick={() => handleNav('/admin')}
                className="px-2 min-h-[42px] text-xs font-semibold text-[#15803D] bg-emerald-50 rounded-lg"
              >
                Store Admin
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* FreshCart-Inspired Clean White Footer */}
      <footer className="bg-white text-slate-600 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#15803D] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                {activeBusiness.name.charAt(0).toUpperCase()}
              </span>
              <span className="text-lg font-bold text-[#15803D] font-display tracking-tight">
                {activeBusiness.name}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {activeBusiness.description}
            </p>
            <div className="text-xs text-slate-500 space-y-1.5 pt-1">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                <span>{activeBusiness.address || activeBusiness.city}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                <span>
                  Open {activeBusiness.openingHours || '08:00 AM'} – {activeBusiness.closingHours || '11:30 PM'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3.5">
              Shop
            </h4>
            <ul className="space-y-2.5 text-xs font-medium">
              {categories.slice(0, 4).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(`/catalog?category=${encodeURIComponent(cat.id)}`)}
                    className="hover:text-[#15803D] transition-colors"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => handleNav('/catalog')} className="hover:text-[#15803D] transition-colors">
                  View All Products
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-3.5">
              Help &amp; Support
            </h4>
            <ul className="space-y-2.5 text-xs font-medium">
              <li>
                <button type="button" onClick={() => handleNav('/contact')} className="hover:text-[#15803D] transition-colors">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('/track')} className="hover:text-[#15803D] transition-colors">
                  Track Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('/offers')} className="hover:text-[#15803D] transition-colors">
                  Offers &amp; Discounts
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('/location')} className="hover:text-[#15803D] transition-colors">
                  Store Location &amp; Map
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('/loyalty')} className="hover:text-[#15803D] transition-colors">
                  Loyalty Rewards
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Store Portal &amp; Policies
            </h4>
            <div className="text-xs text-slate-500 space-y-1 font-mono">
              <div>Tel: {activeBusiness.phone || '042-35761234'}</div>
              <div className="font-[Arial]">
                WhatsApp:{' '}
                {activeBusiness.whatsappNumber && activeBusiness.whatsappNumber !== '03001234567'
                  ? activeBusiness.whatsappNumber
                  : '03187442105'}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-medium">
              <button type="button" onClick={() => handleNav('/about')} className="hover:text-[#15803D]">
                About
              </button>
              <button type="button" onClick={() => handleNav('/privacy')} className="hover:text-[#15803D]">
                Privacy Policy
              </button>
              <button type="button" onClick={() => handleNav('/terms')} className="hover:text-[#15803D]">
                Terms
              </button>
            </div>
            {businesses.length > 1 && (
              <div className="space-y-1">
                <label htmlFor="footer-store-switch" className="block text-[11px] text-slate-500 font-medium">
                  Switch Storefront
                </label>
                <select
                  id="footer-store-switch"
                  value={activeBusiness.id}
                  onChange={(e) => void selectBusinessById(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.city})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={() => handleNav('/admin')}
              className="inline-flex items-center justify-center px-4 min-h-[38px] text-xs font-semibold bg-[#15803D] text-white rounded-lg hover:bg-[#166534] transition-colors"
            >
              Open Business Admin
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 py-4 px-4 sm:px-6 text-xs text-slate-500 bg-slate-50/70">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <span>
              © {new Date().getFullYear()} {activeBusiness.name}. All rights reserved.
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {activeBusiness.currency} · Cash on Delivery · Easypaisa · JazzCash · Asia/Karachi
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
