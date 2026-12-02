import { ShoppingBag } from 'lucide-react';
import { User } from '../types';

export type ActiveView = 'storefront' | 'orders' | 'admin';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  user: User | null;
  cartCount: number;
  onOpenCart: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  user,
  cartCount,
  onOpenCart,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('storefront')}
          className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-sm"
        >
          CloudStore
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('storefront')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'storefront'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Katalog
          </button>

          <button
            type="button"
            onClick={() => (user ? onNavigate('orders') : onOpenAuth())}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'orders'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Pesanan
          </button>

          <button
            type="button"
            onClick={() => (user?.role === 'admin' ? onNavigate('admin') : onOpenAuth())}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'admin'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Admin Console
          </button>

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors cursor-pointer"
            >
              Keluar ({user.name.split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors cursor-pointer"
            >
              Masuk
            </button>
          )}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-900"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Keranjang</span>
            <span className="font-mono-tabular">({cartCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
