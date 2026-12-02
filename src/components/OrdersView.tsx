import { useEffect, useState, useCallback } from 'react';
import { Package, QrCode, X } from 'lucide-react';
import { Order, formatRupiah } from '../types';
import { api } from '../services/api';
import { PaymentPanel } from './PaymentPanel';

interface OrdersViewProps {
  token: string;
}

export function OrdersView({ token }: OrdersViewProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);

  const loadOrders = useCallback(() => {
    setIsLoading(true);
    api
      .getOrders(token)
      .then((res) => setOrders(res.orders))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.')
      )
      .finally(() => setIsLoading(false));
  }, [token]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const getStatusClass = (status: Order['status']) => {
    if (status === 'Selesai') return 'text-emerald-700';
    if (status === 'Diproses') return 'text-blue-700';
    return 'text-amber-700';
  };

  const getPaymentStatusClass = (paymentStatus: Order['payment_status']) => {
    if (paymentStatus === 'Lunas') return 'text-emerald-700';
    if (paymentStatus === 'COD') return 'text-slate-700';
    return 'text-amber-700';
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-display font-bold text-slate-900">
          Riwayat Pesanan
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Pantau status pembayaran, selesaikan tagihan QRIS/VA, dan lacak pengiriman Anda.
        </p>
      </div>

      {error ? (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      ) : isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="py-16 text-center bg-white border border-slate-200 rounded-xl space-y-3">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-display font-semibold text-slate-900">
            Belum ada pesanan tercatat
          </p>
          <p className="text-sm text-slate-500">
            Pesanan yang Anda checkout dari katalog akan muncul secara otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {order.order_code}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-500 text-xs">
                    {new Date(order.created_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs text-slate-600">
                    {order.payment_method}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span
                    className={`text-xs font-semibold ${getPaymentStatusClass(
                      order.payment_status
                    )}`}
                  >
                    {order.payment_status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-sm">
                  <span className={`font-semibold ${getStatusClass(order.status)}`}>
                    {order.status}
                  </span>
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {formatRupiah(order.total_amount)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {order.items?.map((item, idx) => (
                  <div
                    key={item.id ?? idx}
                    className="flex items-center justify-between text-sm text-slate-700"
                  >
                    <span>
                      {item.product_name}{' '}
                      <span className="text-xs font-mono-tabular text-slate-500">
                        ({item.sku}) × {item.quantity}
                      </span>
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Pengiriman ke: {order.customer_name} — {order.shipping_address}
                </p>

                {order.payment_status === 'Menunggu Pembayaran' && (
                  <button
                    type="button"
                    onClick={() => setPayingOrder(order)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Bayar Sekarang</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Payment Modal for Unpaid Orders */}
      {payingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pembayaran Pesanan"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-display font-semibold text-slate-900">
                  Pembayaran {payingOrder.order_code}
                </h2>
                <p className="text-xs text-slate-500">{payingOrder.payment_method}</p>
              </div>
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                aria-label="Tutup pembayaran"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <PaymentPanel
                order={payingOrder}
                token={token}
                onPaymentConfirmed={(updated) => {
                  setOrders((prev) =>
                    prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o))
                  );
                }}
                onDone={() => setPayingOrder(null)}
                doneLabel="Tutup"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
