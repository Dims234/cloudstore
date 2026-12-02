import { useState, useEffect, FormEvent } from 'react';
import {
  X,
  Minus,
  Plus,
  Trash2,
  ArrowRight,
  QrCode,
  Building2,
  Truck,
} from 'lucide-react';
import { CartItem, Order, User, formatRupiah } from '../types';
import { api } from '../services/api';
import { ProductVisual } from './ProductVisual';
import { PaymentPanel } from './PaymentPanel';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  user: User | null;
  token: string | null;
  onUpdateQuantity: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onOrderSuccess: (order: Order) => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  items,
  user,
  token,
  onUpdateQuantity,
  onRemoveItem,
  onOrderSuccess,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'QRIS' | 'Virtual Account' | 'COD'>(
    'QRIS'
  );
  const [paymentBank, setPaymentBank] = useState<'BCA' | 'Mandiri' | 'BNI'>('BCA');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setCustomerEmail((prev) => prev || user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantity,
    0
  );

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await api.createOrder(
        {
          customer_name: customerName,
          customer_email: customerEmail,
          shipping_address: shippingAddress,
          payment_method: paymentMethod,
          payment_bank: paymentMethod === 'Virtual Account' ? paymentBank : undefined,
          items: items.map((entry) => ({
            product_id: entry.product.id,
            quantity: entry.quantity,
          })),
        },
        token
      );
      setCreatedOrder(res.order);
      onOrderSuccess(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyelesaikan pesanan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setCreatedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Belanja"
    >
      <div className="w-full max-w-lg bg-white h-full flex flex-col border-l border-slate-200 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-display font-semibold text-slate-900">
              {createdOrder
                ? createdOrder.payment_status === 'Menunggu Pembayaran'
                  ? 'Selesaikan Pembayaran'
                  : 'Konfirmasi Pesanan'
                : 'Keranjang Belanja'}
            </h2>
            <p className="text-xs text-slate-500">
              {createdOrder
                ? `Kode Pesanan ${createdOrder.order_code}`
                : `${items.reduce((s, i) => s + i.quantity, 0)} item dipilih`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup keranjang"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {createdOrder ? (
            <PaymentPanel
              order={createdOrder}
              token={token}
              onPaymentConfirmed={(updated) => {
                setCreatedOrder(updated);
                onOrderSuccess(updated);
              }}
              onDone={handleClose}
              doneLabel="Kembali ke Katalog"
            />
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <p className="text-base font-display font-semibold text-slate-900">
                Keranjang Anda masih kosong
              </p>
              <p className="text-sm text-slate-500 max-w-xs">
                Pilih perangkat workspace dari katalog untuk memulai checkout dengan QRIS,
                Virtual Account, atau COD.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="divide-y divide-slate-200 border-b border-slate-200">
                {items.map(({ product, quantity }) => (
                  <div key={product.id} className="py-4 flex gap-4">
                    <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                      <ProductVisual imageUrl={product.image_url} name={product.name} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(product.id)}
                          aria-label={`Hapus ${product.name}`}
                          className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs font-mono-tabular text-slate-500 mt-0.5">
                        {formatRupiah(product.price)} · Maks {product.stock} unit
                      </p>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center border border-slate-300 rounded-lg">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(product.id, -1)}
                            aria-label="Kurangi jumlah"
                            className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-mono-tabular font-semibold text-slate-900">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={quantity >= product.stock}
                            onClick={() => onUpdateQuantity(product.id, 1)}
                            aria-label="Tambah jumlah"
                            className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-mono-tabular font-semibold text-slate-900">
                          {formatRupiah(product.price * quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form id="checkout-form" onSubmit={handleCheckout} className="space-y-5">
                <div className="space-y-4">
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    Detail Pengiriman
                  </h3>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Penerima
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama lengkap penerima"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Konfirmasi
                    </label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="email@domain.com"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alamat Pengiriman Lengkap
                    </label>
                    <textarea
                      required
                      minLength={8}
                      rows={2}
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Jalan, nomor rumah, kecamatan, kota, dan kode pos"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    Metode Pembayaran
                  </h3>

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('QRIS')}
                      className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        paymentMethod === 'QRIS'
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <QrCode className="w-5 h-5 text-slate-900 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            QRIS Instan
                          </p>
                          <p className="text-[11px] text-slate-500">
                            GoPay, OVO, DANA, ShopeePay &amp; Mobile Banking
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-900">
                        {paymentMethod === 'QRIS' ? 'Dipilih' : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('Virtual Account')}
                      className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        paymentMethod === 'Virtual Account'
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Building2 className="w-5 h-5 text-slate-900 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            Virtual Account Bank
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Transfer otomatis BCA, Mandiri, atau BNI
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-900">
                        {paymentMethod === 'Virtual Account' ? 'Dipilih' : ''}
                      </span>
                    </button>

                    {paymentMethod === 'Virtual Account' && (
                      <div className="flex items-center gap-2 pl-2">
                        {(['BCA', 'Mandiri', 'BNI'] as const).map((bank) => (
                          <button
                            key={bank}
                            type="button"
                            onClick={() => setPaymentBank(bank)}
                            className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                              paymentBank === bank
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {bank} VA
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('COD')}
                      className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        paymentMethod === 'COD'
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Truck className="w-5 h-5 text-slate-900 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            Bayar di Tempat (COD)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Gratis ongkir · Bayar saat paket diterima
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-slate-900">
                        {paymentMethod === 'COD' ? 'Dipilih' : ''}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>

        {!createdOrder && items.length > 0 && (
          <div className="p-6 border-t border-slate-200 bg-slate-50 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Total Pembayaran</span>
              <span className="text-lg font-mono-tabular font-bold text-slate-900">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>
                {isSubmitting
                  ? 'Memproses Transaksi...'
                  : paymentMethod === 'QRIS'
                  ? 'Lanjut ke QRIS'
                  : paymentMethod === 'Virtual Account'
                  ? 'Buat Nomor Virtual Account'
                  : 'Konfirmasi Pesanan COD'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
