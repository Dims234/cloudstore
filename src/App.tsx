import { useState } from 'react';
import { CartItem, Order, Product, User } from './types';
import { Navbar, ActiveView } from './components/Navbar';
import { Storefront } from './components/Storefront';
import { OrdersView } from './components/OrdersView';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('storefront');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleAddToCart = (product: Product, quantity: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((entry) => entry.product.id === product.id);
      if (idx === -1) {
        return [...prev, { product, quantity: Math.min(quantity, product.stock) }];
      }
      const next = [...prev];
      const combined = Math.min(product.stock, next[idx].quantity + quantity);
      next[idx] = { product, quantity: combined };
      return next;
    });
    setIsCartOpen(true);
  };

  const handleUpdateCartQuantity = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) => {
          if (entry.product.id !== productId) return entry;
          const nextQty = Math.min(entry.product.stock, entry.quantity + delta);
          return nextQty <= 0 ? null : { ...entry, quantity: nextQty };
        })
        .filter((entry): entry is CartItem => entry !== null)
    );
  };

  const handleRemoveCartItem = (productId: number) => {
    setCart((prev) => prev.filter((entry) => entry.product.id !== productId));
  };

  const handleOrderSuccess = (_order: Order) => {
    setCart([]);
    setRefreshTrigger((n) => n + 1);
  };

  const handleAuthenticated = (authUser: User, authToken: string) => {
    setUser(authUser);
    setToken(authToken);
    if (authUser.role === 'admin') {
      setActiveView('admin');
    }
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    setActiveView('storefront');
  };

  const handleNavigate = (view: ActiveView) => {
    if (view === 'admin' && user?.role !== 'admin') {
      setIsAuthOpen(true);
      return;
    }
    if (view === 'orders' && !token) {
      setIsAuthOpen(true);
      return;
    }
    setActiveView(view);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-[#111827]">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        user={user}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenAuth={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {activeView === 'storefront' && (
          <Storefront
            onAddToCart={handleAddToCart}
            refreshTrigger={refreshTrigger}
          />
        )}

        {activeView === 'orders' && token && <OrdersView token={token} />}

        {activeView === 'admin' && user?.role === 'admin' && token && (
          <AdminDashboard
            token={token}
            onDataChanged={() => setRefreshTrigger((n) => n + 1)}
          />
        )}
      </div>

      <footer className="bg-white border-t border-slate-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>CloudStore — E-Commerce & Cloud Inventory System</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigate('storefront')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className="hover:text-slate-900 cursor-pointer"
            >
              Admin Console
            </button>
            <a href="/health" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Health Check
            </a>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        user={user}
        token={token}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onOrderSuccess={handleOrderSuccess}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
