import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Minus,
  Plus,
  ShoppingBag,
  ArrowDown,
} from 'lucide-react';
import { Category, PaginationInfo, Product, formatRupiah } from '../types';
import { api } from '../services/api';
import { ProductVisual } from './ProductVisual';

interface StorefrontProps {
  onAddToCart: (product: Product, quantity: number) => void;
  refreshTrigger: number;
}

export function Storefront({ onAddToCart, refreshTrigger }: StorefrontProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 6,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'low'>('all');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalQuantity, setModalQuantity] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    api
      .getCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, [refreshTrigger]);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getProducts({
        search: debouncedSearch,
        category_id: selectedCategory,
        stock: stockFilter,
        page,
        limit: 6,
      });
      setProducts(res.products);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog produk.');
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, selectedCategory, stockFilter, page, refreshTrigger]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openProductModal = (product: Product) => {
    setSelectedProduct(product);
    setModalQuantity(1);
  };

  const renderStockLabel = (stock: number) => {
    if (stock === 0) {
      return <span className="text-red-700 font-medium">Stok Habis</span>;
    }
    if (stock < 5) {
      return (
        <span className="text-amber-700 font-medium tabular-nums">
          Sisa {stock} unit · Terbatas
        </span>
      );
    }
    return (
      <span className="text-emerald-700 font-medium tabular-nums">
        Tersedia ({stock})
      </span>
    );
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Storefront Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wider uppercase text-slate-500">
              Hardware Workspace · Inventaris Terintegrasi
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 text-balance leading-[1.12]"
              style={{ fontSize: 'clamp(2rem, 3.6vw, 3.1rem)' }}
            >
              Perangkat Kerja Presisi untuk Ekosistem Cloud Modern.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Katalog perangkat keras workstation, audio studio, dan infrastruktur jaringan lokal
              dengan ketersediaan stok terverifikasi langsung secara real-time.
            </p>
          </div>
          <div>
            <a
              href="#katalog-produk"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <span>Jelajahi Katalog</span>
              <ArrowDown className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="lg:col-span-6 min-h-[280px] lg:min-h-[400px] bg-slate-100">
          <img
            src="/src/assets/images/product_mech_keyboard_1796210550900.jpg"
            alt="Koleksi Perangkat Kerja CloudStore"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Catalog Toolbar & Grid */}
      <section id="katalog-produk" className="space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          {/* Interactive Category Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setPage(1);
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === null
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Semua Kategori
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Search & Availability Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari produk atau SKU..."
                aria-label="Cari produk atau SKU"
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as 'all' | 'available' | 'low');
                setPage(1);
              }}
              aria-label="Filter ketersediaan stok"
              className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="all">Semua Status Stok</option>
              <option value="available">Hanya Stok Tersedia</option>
              <option value="low">Stok Terbatas (&lt; 5)</option>
            </select>
          </div>
        </div>

        {/* Loading, Error, Empty, or Populated Grid */}
        {error ? (
          <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/3 bg-slate-200 rounded" />
                  <div className="h-5 w-3/4 bg-slate-200 rounded" />
                  <div className="h-4 w-1/2 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center bg-white border border-slate-200 rounded-xl space-y-3">
            <p className="text-base font-display font-semibold text-slate-900">
              Tidak ada produk yang cocok dengan pencarian Anda
            </p>
            <p className="text-sm text-slate-500">
              Coba ubah kata kunci pencarian atau pilih kategori lain.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory(null);
                setStockFilter('all');
                setPage(1);
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="aspect-[4/3] w-full bg-slate-100 overflow-hidden cursor-pointer text-left"
                  >
                    <ProductVisual
                      imageUrl={product.image_url}
                      name={product.name}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="uppercase tracking-wide font-medium">
                          {product.category_name || 'Perangkat'}
                        </span>
                        <span aria-hidden="true">·</span>
                        {renderStockLabel(product.stock)}
                      </div>

                      <h3 className="text-base font-display font-semibold text-slate-900 leading-snug">
                        <button
                          type="button"
                          onClick={() => openProductModal(product)}
                          className="text-left hover:underline underline-offset-2 cursor-pointer"
                        >
                          {product.name}
                        </button>
                      </h3>

                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-[15px] font-mono-tabular font-bold text-slate-900">
                        {formatRupiah(product.price)}
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openProductModal(product)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={product.stock === 0}
                          onClick={() => onAddToCart(product, 1)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          {product.stock === 0 ? 'Habis' : '+ Keranjang'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <p className="text-xs text-slate-500 tabular-nums">
                  Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total}{' '}
                  produk)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Product Detail Modal (PDP) */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-title"
        >
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className="aspect-[4/3] md:aspect-auto bg-slate-100">
              <ProductVisual
                imageUrl={selectedProduct.image_url}
                name={selectedProduct.name}
                className="w-full h-full"
              />
            </div>

            <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="text-xs text-slate-500 space-x-2">
                    <span className="uppercase tracking-wider font-semibold">
                      {selectedProduct.category_name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{selectedProduct.sku}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    aria-label="Tutup detail produk"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <h2
                  id="pdp-title"
                  className="text-2xl font-display font-bold text-slate-900 leading-tight"
                >
                  {selectedProduct.name}
                </h2>

                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-xl font-mono-tabular font-bold text-slate-900">
                    {formatRupiah(selectedProduct.price)}
                  </span>
                  <span className="text-xs">{renderStockLabel(selectedProduct.stock)}</span>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {selectedProduct.description}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-4">
                {selectedProduct.stock > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Jumlah</span>
                    <div className="inline-flex items-center border border-slate-300 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setModalQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Kurangi jumlah"
                        className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="px-4 text-sm font-mono-tabular font-semibold text-slate-900">
                        {modalQuantity}
                      </span>
                      <button
                        type="button"
                        disabled={modalQuantity >= selectedProduct.stock}
                        onClick={() =>
                          setModalQuantity((q) =>
                            Math.min(selectedProduct.stock, q + 1)
                          )
                        }
                        aria-label="Tambah jumlah"
                        className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={selectedProduct.stock === 0}
                  onClick={() => {
                    onAddToCart(selectedProduct, modalQuantity);
                    setSelectedProduct(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>
                    {selectedProduct.stock === 0
                      ? 'Stok Sedang Kosong'
                      : `Tambah ke Keranjang · ${formatRupiah(
                          selectedProduct.price * modalQuantity
                        )}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
