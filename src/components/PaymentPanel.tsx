import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, Check, QrCode, Building2, Truck, Clock } from 'lucide-react';
import { Order, formatRupiah } from '../types';
import { api } from '../services/api';

interface PaymentPanelProps {
  order: Order;
  token: string | null;
  onPaymentConfirmed: (updatedOrder: Order) => void;
  onDone: () => void;
  doneLabel?: string;
}

export function PaymentPanel({
  order: initialOrder,
  token,
  onPaymentConfirmed,
  onDone,
  doneLabel = 'Kembali ke Katalog',
}: PaymentPanelProps) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [copied, setCopied] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  // Generate scannable QRIS payload using qrcode library
  useEffect(() => {
    if (
      order.payment_method !== 'QRIS' ||
      order.payment_status !== 'Menunggu Pembayaran'
    ) {
      return;
    }

    const qrisPayload = [
      '000201010212',
      `26580014ID.CLOUDSTORE.QRIS0118${order.payment_reference || order.order_code}`,
      `52045732`,
      `5303360`,
      `54${String(order.total_amount).length.toString().padStart(2, '0')}${order.total_amount}`,
      `5802ID`,
      `5918CLOUDSTORE JAKARTA`,
      `62200116${order.order_code}`,
    ].join('');

    QRCode.toDataURL(qrisPayload, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [order]);

  // Countdown timer for pending QRIS / Virtual Account payment
  useEffect(() => {
    if (order.payment_status !== 'Menunggu Pembayaran') return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [order.payment_status]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleCopyRef = async () => {
    const text = order.payment_reference || order.order_code;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleConfirmPayment = async () => {
    setError(null);
    setIsConfirming(true);
    try {
      const res = await api.confirmPayment(order.id, order.order_code, token);
      const updated = { ...order, ...res.order };
      setOrder(updated);
      onPaymentConfirmed(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.');
    } finally {
      setIsConfirming(false);
    }
  };

  // State 1: Paid or COD confirmed
  if (order.payment_status === 'Lunas' || order.payment_status === 'COD') {
    return (
      <div className="space-y-6">
        <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {order.payment_status === 'Lunas'
                ? 'Pembayaran Berhasil Diverifikasi'
                : 'Pesanan COD Berhasil Dikonfirmasi'}
            </span>
          </div>
          <p className="text-xs text-emerald-900/80 leading-relaxed">
            {order.payment_status === 'Lunas'
              ? 'Dana telah diterima dan pesanan otomatis diproses oleh tim gudang CloudStore.'
              : 'Siapkan pembayaran tunai atau QR kurir sesuai total tagihan saat paket tiba.'}
          </p>
        </div>

        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="p-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Kode Pesanan</span>
            <span className="font-mono-tabular font-semibold text-slate-900">
              {order.order_code}
            </span>
          </div>
          <div className="p-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Penerima</span>
            <span className="font-medium text-slate-900">{order.customer_name}</span>
          </div>
          <div className="p-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Metode Pembayaran</span>
            <span className="font-medium text-slate-900">
              {order.payment_method}
              {order.payment_reference ? ` · ${order.payment_reference}` : ''}
            </span>
          </div>
          <div className="p-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Status Pembayaran / Pesanan</span>
            <span className="font-semibold text-emerald-700">
              {order.payment_status} · {order.status}
            </span>
          </div>
          <div className="p-4 flex items-center justify-between text-sm font-semibold">
            <span className="text-slate-900">Total Tagihan</span>
            <span className="font-mono-tabular text-slate-900">
              {formatRupiah(order.total_amount)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onDone}
          className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {doneLabel}
        </button>
      </div>
    );
  }

  // State 2: Waiting for QRIS or Virtual Account payment
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <Clock className="w-4 h-4 text-amber-700" />
          <span>Menunggu Pembayaran</span>
        </div>
        <span className="font-mono-tabular font-bold">
          {mins}:{secs}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {order.payment_method === 'QRIS' ? (
        <div className="border border-slate-200 rounded-xl p-5 text-center space-y-4 bg-white">
          <div className="flex items-center justify-center gap-2 text-sm font-display font-bold text-slate-900">
            <QrCode className="w-4 h-4" />
            <span>QRIS CloudStore Indonesia</span>
          </div>
          <p className="text-xs text-slate-500">
            NMID: <span className="font-mono-tabular">ID102612000481</span> · Scan dengan
            GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
          </p>

          <div className="inline-flex p-3 bg-white border border-slate-200 rounded-xl shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QRIS untuk pesanan ${order.order_code}`}
                className="w-48 h-48"
              />
            ) : (
              <div className="w-48 h-48 bg-slate-100 animate-pulse rounded-lg" />
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1">
            <p className="text-xs text-slate-500">Total Pembayaran</p>
            <p className="text-xl font-mono-tabular font-bold text-slate-900">
              {formatRupiah(order.total_amount)}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-400">
              Ref: {order.payment_reference || order.order_code}
            </p>
          </div>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
          <div className="flex items-center gap-2 text-sm font-display font-bold text-slate-900">
            <Building2 className="w-4 h-4" />
            <span>Transfer Virtual Account</span>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">Nomor Virtual Account</p>
              <p className="text-base font-mono-tabular font-bold text-slate-900 mt-0.5">
                {order.payment_reference}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin' : 'Salin'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-sm pt-2 border-t border-slate-100">
            <span className="text-slate-600">Nominal Transfer Tepat</span>
            <span className="font-mono-tabular font-bold text-slate-900">
              {formatRupiah(order.total_amount)}
            </span>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Buka aplikasi m-Banking Anda → pilih menu Virtual Account → masukkan nomor di
            atas dan pastikan nama merchant <strong>CloudStore Indonesia</strong>.
          </p>
        </div>
      )}

      <div className="space-y-2.5">
        <button
          type="button"
          disabled={isConfirming}
          onClick={handleConfirmPayment}
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {order.payment_method === 'QRIS' ? (
            <QrCode className="w-4 h-4" />
          ) : (
            <Truck className="w-4 h-4" />
          )}
          <span>
            {isConfirming
              ? 'Memverifikasi Pembayaran...'
              : order.payment_method === 'QRIS'
              ? 'Konfirmasi Pembayaran QRIS'
              : 'Konfirmasi Transfer Virtual Account'}
          </span>
        </button>

        <button
          type="button"
          onClick={onDone}
          className="w-full py-2.5 px-4 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          Bayar Nanti &amp; {doneLabel}
        </button>
      </div>
    </div>
  );
}
