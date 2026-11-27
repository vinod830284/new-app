import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';

import { useSession } from './auth/session';
import { useCart } from './lib/queries';
import { AccountPage } from './pages/buyer/AccountPage';
import { BagPage } from './pages/buyer/BagPage';
import { CheckoutPage } from './pages/buyer/CheckoutPage';
import { OrderPage, OrdersPage } from './pages/buyer/OrdersPage';
import { ProductPage } from './pages/buyer/ProductPage';
import { ShopPage } from './pages/buyer/ShopPage';
import { SignInPage } from './pages/buyer/SignInPage';
import { WishlistPage } from './pages/buyer/WishlistPage';
import { DashboardPage } from './pages/seller/DashboardPage';
import { ProductEditorPage } from './pages/seller/ProductEditorPage';
import { SellerOrderPage, SellerOrdersPage } from './pages/seller/SellerOrdersPage';
import { SellerProductsPage } from './pages/seller/SellerProductsPage';
import { Icon } from './ui/Icon';
import { SearchBox } from './ui/SearchBox';
import { addSearch } from './lib/recent';
import { Loading } from './ui/kit';

export function App() {
  const { status, role, can } = useSession();
  if (status === 'restoring') return <Loading label="Dummy Brand" />;
  if (status === 'signed_out') {
    return (
      <Routes>
        <Route path="*" element={<SignInPage />} />
      </Routes>
    );
  }
  const seller = can('seller:manage-products');
  return (
    <Routes>
      <Route element={<DesktopShell />}>
      <Route element={<TabLayout />}>
        <Route index element={role === 'seller' ? <DashboardPage /> : <ShopPage />} />
        <Route path="wishlist" element={<WishlistPage />} />
        <Route path="bag" element={<BagPage />} />
        <Route path="account" element={<AccountPage />} />
        {seller ? (
          <>
            <Route path="seller/products" element={<SellerProductsPage />} />
            <Route path="seller/orders" element={<SellerOrdersPage />} />
          </>
        ) : null}
      </Route>
      <Route path="product/:id" element={<ProductPage />} />
      <Route path="checkout" element={<CheckoutPage />} />
      <Route path="orders" element={<OrdersPage />} />
      <Route path="orders/:id" element={<OrderPage />} />
      {/* Seller routes exist only with the server's permission (like the app's navigator). */}
      {seller ? (
        <>
          <Route path="seller/products/new" element={<ProductEditorPage />} />
          <Route path="seller/products/:id" element={<ProductEditorPage />} />
          <Route path="seller/orders/:id" element={<SellerOrderPage />} />
        </>
      ) : null}
      <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

const pathnameIsShop = (pathname: string) => pathname === '/';

function useTabs() {
  const { role } = useSession();
  const cart = useCart();
  const count = cart.data?.totals.itemCount ?? 0;
  return role === 'seller'
    ? [
        { to: '/', label: 'Dashboard', icon: 'grid' as const },
        { to: '/seller/products', label: 'Products', icon: 'box' as const },
        { to: '/seller/orders', label: 'Orders', icon: 'list' as const },
        { to: '/account', label: 'Account', icon: 'user' as const },
      ]
    : [
        { to: '/', label: 'Shop', icon: 'home' as const },
        { to: '/wishlist', label: 'Wishlist', icon: 'heart' as const },
        { to: '/bag', label: 'Bag', icon: 'bag' as const, badge: count || undefined },
        { to: '/account', label: 'Account', icon: 'user' as const },
      ];
}

/** Desktop (≥ 960px): a floating glass top bar with logo, links, search and bag. Phones keep the tab bar. */
function DesktopShell() {
  const tabs = useTabs();
  const { role } = useSession();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [urlParams] = useSearchParams();
  const urlQuery = pathnameIsShop(useLocation().pathname) ? urlParams.get('q') ?? '' : '';
  // Keep the box in step with the URL (Back, "clear search", a suggestion that navigates away).
  useEffect(() => setQuery(urlQuery), [urlQuery]);
  // New page → start at the top (back/forward keeps the browser's scroll position).
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0 });
  }, [pathname, navigationType]);
  const search = (term: string) => {
    addSearch(term);
    navigate(`/?q=${encodeURIComponent(term)}`);
  };
  return (
    <>
      <nav className="topnav glass" aria-label="Main">
        <NavLink to="/" className="logo">
          <span className="mark" aria-hidden="true" />
          Dummy Brand
        </NavLink>
        <div className="nav-links">
          {tabs.map(tab => (
            <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
              {tab.label}
              {'badge' in tab && tab.badge ? ` (${tab.badge})` : ''}
            </NavLink>
          ))}
        </div>
        <div className="nav-tools">
          {role === 'buyer' ? (
            <div role="search"><SearchBox className="nav-search-box" value={query} onChange={setQuery} onSearch={search} /></div>
          ) : (
            <NavLink to="/seller/products/new" className="button primary">+ Product</NavLink>
          )}
        </div>
      </nav>
      <Outlet />
    </>
  );
}

/** Floating glass tab bar, buyer or seller tabs by mode (same as the app). */
function TabLayout() {
  const tabs = useTabs();
  return (
    <>
      <Outlet />
      <nav className="tabbar glass" aria-label="Tabs">
        {tabs.map(tab => (
          <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className={({ isActive }) => (isActive ? 'tab on' : 'tab')}>
            {({ isActive }) => (
              <>
            <span className="tab-icon">
              <Icon name={tab.icon} filled={isActive && tab.icon !== 'list' && tab.icon !== 'box'} />
              {'badge' in tab && tab.badge ? <span className="badge-count">{tab.badge}</span> : null}
            </span>
            <span className="tab-label">{tab.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
