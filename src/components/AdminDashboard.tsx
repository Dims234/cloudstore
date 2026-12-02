import { useState, useEffect, useRef, useCallback, FormEvent, ChangeEvent } from 'react';
import Chart from 'chart.js/auto';
import {
  LayoutDashboard,
  Package,
  Tags,
  ClipboardList,
  Plus,
  Pencil,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import {
  AnalyticsData,
  Category,
  Order,
  PaginationInfo,
  Product,
  formatRupiah,
} from '../types';
import { api } from '../services/api';
import { ProductVisual } from './ProductVisual';

interface AdminDashboardProps {
  token: string;
  onDataChanged: () => void;
}

type AdminSection = 'analytics' | 'products' | 'categories' | 'orders';

export function AdminDashboard({ token, onDataChanged }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('analytics');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 8,
    total: 0,
    totalPages: 1,
  });
  const [orders, setOrders] = useState<Order[]>([]);

  // Filters for Products tab
  const [prodSearch, setProdSearch] = useState('');
  const [debouncedProdSearch, setDebouncedProdSearch] = useState('');
  const [prodCategory, setProdCategory] = useState<number | null>(null);
  const [prodPage, setProdPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Product Form Modal State
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategoryId, setPCategoryId] = useState<number>(1);
  const [pPrice, setPPrice] = useState('');
  const [pStock, setPStock] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pFile, setPFile] = useState<File | null>(null);
  const [pPreviewUrl, setPPreviewUrl] = useState<string>('');
  const [pFormError, setPFormError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'product' | 'category';
    id: number;
    name: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Category Form State
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [cName, setCName] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  // Chart.js Refs
  const barCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const doughnutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const barChartRef = useRef<Chart | null>(null);
  const doughnutChartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedProdSearch(prodSearch);
      setProdPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [prodSearch]);

  const loadCoreData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [analyticsRes, catRes, ordersRes] = await Promise.all([
        api.getAnalytics(token),
        api.getCategories(),
        api.getOrders(token),
      ]);
      setAnalytics(analyticsRes);
      setCategories(catRes.categories);
      setOrders(ordersRes.orders);
      if (catRes.categories.length > 0 && !pCategoryId) {
        setPCategoryId(catRes.categories[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat data dashboard.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [token, pCategoryId]);

  const loadProducts = useCallback(async () => {
    try {
      const res = await api.getProducts({
        search: debouncedProdSearch,
        category_id: prodCategory,
        page: prodPage,
        limit: 8,
      });
      setProducts(res.products);
      setPagination(res.pagination);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat produk.',
      });
    }
  }, [debouncedProdSearch, prodCategory, prodPage]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Render Chart.js Graphs when on Analytics section
  useEffect(() => {
    if (section !== 'analytics' || !analytics) return;

    const labels = analytics.categoryDistribution.map((d) => d.categoryName);
    const stockValues = analytics.categoryDistribution.map((d) => d.totalStock);
    const valueValues = analytics.categoryDistribution.map((d) =>
      Math.round(d.inventoryValue / 1000000)
    );

    if (barChartRef.current) {
      barChartRef.current.destroy();
      barChartRef.current = null;
    }
    if (doughnutChartRef.current) {
      doughnutChartRef.current.destroy();
      doughnutChartRef.current = null;
    }

    if (barCanvasRef.current) {
      barChartRef.current = new Chart(barCanvasRef.current, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Total Unit Stok',
              data: stockValues,
              backgroundColor: ['#0F172A', '#334155', '#64748B', '#94A3B8'],
              borderRadius: 6,
              barThickness: 36,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: '#F1F5F9' },
              ticks: { precision: 0, color: '#64748B' },
            },
            x: {
              grid: { display: false },
              ticks: { color: '#334155' },
            },
          },
        },
      });
    }

    if (doughnutCanvasRef.current) {
      doughnutChartRef.current = new Chart(doughnutCanvasRef.current, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [
            {
              label: 'Nilai Inventaris (Juta Rp)',
              data: valueValues,
              backgroundColor: ['#0F172A', '#1E40AF', '#047857', '#B45309'],
              borderWidth: 2,
              borderColor: '#FFFFFF',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                boxWidth: 12,
                padding: 16,
                color: '#334155',
              },
            },
          },
        },
      });
    }

    return () => {
      if (barChartRef.current) {
        barChartRef.current.destroy();
        barChartRef.current = null;
      }
      if (doughnutChartRef.current) {
        doughnutChartRef.current.destroy();
        doughnutChartRef.current = null;
      }
    };
  }, [section, analytics]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPSku('');
    setPCategoryId(categories[0]?.id || 1);
    setPPrice('');
    setPStock('10');
    setPDescription('');
    setPFile(null);
    setPPreviewUrl('');
    setPFormError(null);
    setIsProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPSku(product.sku);
    setPCategoryId(product.category_id);
    setPPrice(String(product.price));
    setPStock(String(product.stock));
    setPDescription(product.description);
    setPFile(null);
    setPPreviewUrl(
      product.image_url.startsWith('svg:') ? '' : product.image_url
    );
    setPFormError(null);
    setIsProductModalOpen(true);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setPFormError('Format gambar harus JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPFormError('Ukuran gambar maksimal 2MB.');
      return;
    }

    setPFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPPreviewUrl(objectUrl);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setPFormError(null);
    setIsSavingProduct(true);

    try {
      const formData = new FormData();
      formData.append('name', pName);
      formData.append('sku', pSku);
      formData.append('category_id', String(pCategoryId));
      formData.append('price', pPrice);
      formData.append('stock', pStock);
      formData.append('description', pDescription);
      if (pFile) {
        formData.append('image', pFile);
      }

      if (editingProduct) {
        await api.updateProduct(editingProduct.id, formData, token);
        setFeedback({ type: 'success', text: `Produk "${pName}" berhasil diperbarui.` });
      } else {
        await api.createProduct(formData, token);
        setFeedback({ type: 'success', text: `Produk "${pName}" berhasil ditambahkan.` });
      }

      setIsProductModalOpen(false);
      await Promise.all([loadProducts(), loadCoreData()]);
      onDataChanged();
    } catch (err) {
      setPFormError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    setIsSavingCategory(true);
    setFeedback(null);

    try {
      if (editingCategory) {
        await api.updateCategory(
          editingCategory.id,
          { name: cName, description: cDescription },
          token
        );
        setFeedback({ type: 'success', text: `Kategori "${cName}" berhasil diperbarui.` });
      } else {
        await api.createCategory({ name: cName, description: cDescription }, token);
        setFeedback({ type: 'success', text: `Kategori "${cName}" berhasil ditambahkan.` });
      }
      setEditingCategory(null);
      setCName('');
      setCDescription('');
      await loadCoreData();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kategori.',
      });
    } finally {
      setIsSavingCategory(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setFeedback(null);

    try {
      if (deleteTarget.kind === 'product') {
        await api.deleteProduct(deleteTarget.id, token);
        setFeedback({
          type: 'success',
          text: `Produk "${deleteTarget.name}" dan gambarnya berhasil dihapus.`,
        });
        await Promise.all([loadProducts(), loadCoreData()]);
      } else {
        await api.deleteCategory(deleteTarget.id, token);
        setFeedback({
          type: 'success',
          text: `Kategori "${deleteTarget.name}" berhasil dihapus.`,
        });
        await loadCoreData();
      }
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus data.',
      });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleOrderStatusChange = async (
    orderId: number,
    nextStatus: 'Pending' | 'Diproses' | 'Selesai'
  ) => {
    setFeedback(null);
    try {
      await api.updateOrderStatus(orderId, nextStatus, token);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
      setFeedback({
        type: 'success',
        text: `Status pesanan berhasil diubah menjadi ${nextStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.',
      });
    }
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'analytics', label: 'Ringkasan & Analitik', icon: LayoutDashboard },
    { id: 'products', label: 'Manajemen Produk', icon: Package },
    { id: 'categories', label: 'Manajemen Kategori', icon: Tags },
    { id: 'orders', label: 'Daftar Pesanan', icon: ClipboardList },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row gap-8">
      {/* Sidebar Navigation */}
      <aside className="lg:w-60 shrink-0 space-y-2">
        <div className="px-3 pb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Admin Console
          </p>
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 space-y-6">
        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-4 px-4 py-3 rounded-xl border text-sm font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup notifikasi"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section 1: Analytics & Dashboard */}
        {section === 'analytics' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-2xl font-display font-bold text-slate-900">
                  Dashboard Inventaris & Penjualan
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Ringkasan ketersediaan stok, nilai gudang, dan transaksi pesanan masuk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSection('products');
                  openCreateProduct();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk</span>
              </button>
            </div>

            {isLoading || !analytics ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                {/* 4 KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">Total Produk Aktif</p>
                    <p className="text-2xl font-mono-tabular font-bold text-slate-900">
                      {analytics.kpis.totalProducts}
                    </p>
                    <p className="text-xs text-slate-500">SKU terdaftar</p>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">Total Stok Tersedia</p>
                    <p className="text-2xl font-mono-tabular font-bold text-slate-900">
                      {analytics.kpis.totalStock}
                    </p>
                    <p className="text-xs text-slate-500">Unit siap kirim</p>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">
                      Peringatan Stok Menipis (&lt; 5)
                    </p>
                    <p
                      className={`text-2xl font-mono-tabular font-bold ${
                        analytics.kpis.lowStockCount > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {analytics.kpis.lowStockCount}
                    </p>
                    <p className="text-xs text-slate-500">
                      {analytics.kpis.lowStockCount > 0
                        ? 'Perlu pengisian ulang segera'
                        : 'Seluruh stok dalam batas aman'}
                    </p>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">
                      Total Pendapatan Simulasi
                    </p>
                    <p className="text-2xl font-mono-tabular font-bold text-slate-900">
                      {formatRupiah(analytics.kpis.totalRevenue)}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Dari {analytics.kpis.totalOrders} pesanan masuk
                    </p>
                  </div>
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-display font-semibold text-slate-900">
                        Distribusi Stok per Kategori
                      </h2>
                      <p className="text-xs text-slate-500">
                        Jumlah total unit fisik yang tersedia pada setiap kategori produk.
                      </p>
                    </div>
                    <div className="h-64">
                      <canvas ref={barCanvasRef} />
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-display font-semibold text-slate-900">
                        Proporsi Nilai Inventaris (Juta Rp)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Estimasi nilai aset stok gudang berdasarkan kategori.
                      </p>
                    </div>
                    <div className="h-64">
                      <canvas ref={doughnutCanvasRef} />
                    </div>
                  </div>
                </div>

                {/* Low Stock Alert List */}
                {analytics.lowStockProducts.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <h2 className="text-sm font-display font-semibold text-slate-900">
                          Daftar Produk Stok Menipis (&lt; 5 Unit)
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection('products')}
                        className="text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                      >
                        Kelola Semua Produk →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-6">SKU</th>
                            <th className="py-2.5 px-6">Nama Produk</th>
                            <th className="py-2.5 px-6">Kategori</th>
                            <th className="py-2.5 px-6 text-right">Sisa Stok</th>
                            <th className="py-2.5 px-6 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.lowStockProducts.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-6 font-mono-tabular text-xs text-slate-600">
                                {item.sku}
                              </td>
                              <td className="py-3 px-6 font-medium text-slate-900">
                                {item.name}
                              </td>
                              <td className="py-3 px-6 text-slate-600">{item.category_name}</td>
                              <td className="py-3 px-6 text-right font-mono-tabular font-semibold text-amber-700">
                                {item.stock} unit
                              </td>
                              <td className="py-3 px-6 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const full = products.find((p) => p.id === item.id);
                                    if (full) {
                                      openEditProduct(full);
                                    } else {
                                      setSection('products');
                                    }
                                  }}
                                  className="text-xs font-semibold text-slate-900 underline underline-offset-2 cursor-pointer"
                                >
                                  Restock
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Section 2: Product Management CRUD */}
        {section === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-2xl font-display font-bold text-slate-900">
                  Manajemen Produk & Gambar
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Tambah, perbarui, dan hapus produk beserta unggahan gambar (JPG/PNG/WEBP, maks 2MB).
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk Baru</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Cari nama produk atau SKU..."
                  className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <select
                value={prodCategory ?? ''}
                onChange={(e) => {
                  setProdCategory(e.target.value ? Number(e.target.value) : null);
                  setProdPage(1);
                }}
                aria-label="Filter kategori produk"
                className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Produk</th>
                      <th className="py-3 px-5">SKU</th>
                      <th className="py-3 px-5">Kategori</th>
                      <th className="py-3 px-5 text-right">Harga</th>
                      <th className="py-3 px-5 text-right">Stok</th>
                      <th className="py-3 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          Tidak ada produk ditemukan.
                        </td>
                      </tr>
                    ) : (
                      products.map((product) => (
                        <tr key={product.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-9 rounded-md overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                                <ProductVisual
                                  imageUrl={product.image_url}
                                  name={product.name}
                                />
                              </div>
                              <span className="font-medium text-slate-900">
                                {product.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-5 font-mono-tabular text-xs text-slate-600">
                            {product.sku}
                          </td>
                          <td className="py-3 px-5 text-slate-600">
                            {product.category_name}
                          </td>
                          <td className="py-3 px-5 text-right font-mono-tabular font-medium text-slate-900">
                            {formatRupiah(product.price)}
                          </td>
                          <td className="py-3 px-5 text-right font-mono-tabular">
                            <span
                              className={
                                product.stock === 0
                                  ? 'text-red-700 font-semibold'
                                  : product.stock < 5
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-900'
                              }
                            >
                              {product.stock}
                            </span>
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditProduct(product)}
                                aria-label={`Edit ${product.name}`}
                                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: 'product',
                                    id: product.id,
                                    name: product.name,
                                  })
                                }
                                aria-label={`Hapus ${product.name}`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {pagination.totalPages > 1 && (
                <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    Halaman {pagination.page} dari {pagination.totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={prodPage <= 1}
                      onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={prodPage >= pagination.totalPages}
                      onClick={() =>
                        setProdPage((p) => Math.min(pagination.totalPages, p + 1))
                      }
                      className="p-1.5 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section 3: Category Management */}
        {section === 'categories' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h1 className="text-2xl font-display font-bold text-slate-900">
                Manajemen Kategori
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Kelola taksonomi kategori produk yang tampil di katalog storefront.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveCategory}
                className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-display font-semibold text-slate-900">
                  {editingCategory ? 'Edit Kategori' : 'Tambah Kategori Baru'}
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Kategori
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Contoh: Server Rack"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deskripsi Singkat
                  </label>
                  <textarea
                    rows={3}
                    value={cDescription}
                    onChange={(e) => setCDescription(e.target.value)}
                    placeholder="Keterangan singkat kategori..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSavingCategory}
                    className="flex-1 py-2 px-4 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingCategory
                      ? 'Menyimpan...'
                      : editingCategory
                      ? 'Simpan Perubahan'
                      : 'Tambah Kategori'}
                  </button>
                  {editingCategory && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategory(null);
                        setCName('');
                        setCDescription('');
                      }}
                      className="py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Kategori</th>
                      <th className="py-3 px-5 text-right">Jumlah Produk</th>
                      <th className="py-3 px-5 text-right">Total Stok</th>
                      <th className="py-3 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-slate-900">{cat.name}</p>
                          <p className="text-xs text-slate-500">{cat.description}</p>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-tabular text-slate-700">
                          {cat.product_count ?? 0}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-tabular text-slate-700">
                          {cat.total_stock ?? 0}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategory(cat);
                                setCName(cat.name);
                                setCDescription(cat.description);
                              }}
                              aria-label={`Edit ${cat.name}`}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'category',
                                  id: cat.id,
                                  name: cat.name,
                                })
                              }
                              aria-label={`Hapus ${cat.name}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Section 4: Orders Monitoring & Status Update */}
        {section === 'orders' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <h1 className="text-2xl font-display font-bold text-slate-900">
                Monitoring Pesanan Masuk
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Perbarui progres pemenuhan pesanan pelanggan (Pending, Diproses, Selesai).
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Kode Pesanan</th>
                      <th className="py-3 px-5">Pelanggan</th>
                      <th className="py-3 px-5">Item</th>
                      <th className="py-3 px-5">Pembayaran</th>
                      <th className="py-3 px-5 text-right">Total</th>
                      <th className="py-3 px-5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          Belum ada pesanan masuk.
                        </td>
                      </tr>
                    ) : (
                      orders.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3.5 px-5">
                            <p className="font-mono-tabular font-semibold text-slate-900">
                              {order.order_code}
                            </p>
                            <p className="text-xs text-slate-500">
                              {new Date(order.created_at).toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </p>
                          </td>
                          <td className="py-3.5 px-5">
                            <p className="font-medium text-slate-900">
                              {order.customer_name}
                            </p>
                            <p className="text-xs text-slate-500">{order.customer_email}</p>
                            <p className="text-xs text-slate-400 mt-0.5 max-w-xs line-clamp-1">
                              {order.shipping_address}
                            </p>
                          </td>
                          <td className="py-3.5 px-5 text-xs text-slate-700 space-y-1">
                            {order.items?.map((it, idx) => (
                              <div key={it.id ?? idx}>
                                {it.product_name} ×{' '}
                                <span className="font-mono-tabular font-semibold">
                                  {it.quantity}
                                </span>
                              </div>
                            ))}
                          </td>
                          <td className="py-3.5 px-5 text-xs">
                            <p className="font-semibold text-slate-900">
                              {order.payment_method}
                            </p>
                            <p
                              className={`font-medium ${
                                order.payment_status === 'Lunas'
                                  ? 'text-emerald-700'
                                  : order.payment_status === 'COD'
                                  ? 'text-slate-600'
                                  : 'text-amber-700'
                              }`}
                            >
                              {order.payment_status}
                            </p>
                            {order.payment_reference && (
                              <p className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                                {order.payment_reference}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono-tabular font-semibold text-slate-900">
                            {formatRupiah(order.total_amount)}
                          </td>
                          <td className="py-3.5 px-5">
                            <select
                              value={order.status}
                              onChange={(e) =>
                                handleOrderStatusChange(
                                  order.id,
                                  e.target.value as 'Pending' | 'Diproses' | 'Selesai'
                                )
                              }
                              aria-label={`Ubah status pesanan ${order.order_code}`}
                              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer"
                            >
                              <option value="Pending">Pending</option>
                              <option value="Diproses">Diproses</option>
                              <option value="Selesai">Selesai</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
        >
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2
                id="product-modal-title"
                className="text-lg font-display font-semibold text-slate-900"
              >
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                aria-label="Tutup modal produk"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="p-6 space-y-4 overflow-y-auto"
            >
              {pFormError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                >
                  {pFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Produk
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Contoh: Keychron CNC-75"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SKU
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value.toUpperCase())}
                    placeholder="CS-KBD-001"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={pCategoryId}
                    onChange={(e) => setPCategoryId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1000}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    placeholder="1500000"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stok Unit
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    placeholder="15"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Produk
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={pDescription}
                  onChange={(e) => setPDescription(e.target.value)}
                  placeholder="Spesifikasi dan fitur utama perangkat..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Foto Produk (JPG, PNG, WEBP · Maks 2MB)
                </label>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{pFile ? 'Ganti Gambar' : 'Pilih File Gambar'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>

                  {pPreviewUrl && (
                    <img
                      src={pPreviewUrl}
                      alt="Preview produk"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {isSavingProduct
                    ? 'Menyimpan...'
                    : editingProduct
                    ? 'Simpan Perubahan'
                    : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-xl p-6 space-y-4">
            <h3 className="text-base font-display font-semibold text-slate-900">
              Konfirmasi Penghapusan
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.name}</span>?
              Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
