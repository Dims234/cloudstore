import { useEffect, useState, FormEvent } from 'react';
import { X, Lock, UserPlus, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { User } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: User, token: string) => void;
}

type AuthTab = 'login' | 'register' | 'claim-admin';

export function AuthModal({ isOpen, onClose, onAuthenticated }: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [adminClaimed, setAdminClaimed] = useState<boolean>(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    api
      .getAdminStatus()
      .then((res) => {
        setAdminClaimed(res.claimed);
      })
      .catch(() => {
        setAdminClaimed(true);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const resetForm = (nextTab: AuthTab) => {
    setActiveTab(nextTab);
    setError(null);
    setPassword('');
    if (nextTab === 'claim-admin') {
      setName('Administrator CloudStore');
      setEmail('admin@cloudstore.id');
    } else if (nextTab === 'register') {
      setName('');
      setEmail('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (activeTab === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (activeTab === 'register') {
        const res = await api.register({ name, email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else {
        const res = await api.claimAdmin({ name, email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 id="auth-modal-title" className="text-lg font-display font-semibold text-slate-900">
            Akses Akun CloudStore
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal autentikasi"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => resetForm('login')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => resetForm('register')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Customer
            </button>
            {!adminClaimed && (
              <button
                type="button"
                onClick={() => resetForm('claim-admin')}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'claim-admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Setup Admin
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {activeTab === 'claim-admin' && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
              Belum ada akun Admin yang terdaftar di workspace ini. Buat kredensial Admin pertama
              untuk mengakses Dashboard Analitik dan Manajemen Inventaris.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {(activeTab === 'register' || activeTab === 'claim-admin') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap Anda"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Alamat Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@domain.com"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {activeTab === 'login' && <Lock className="w-4 h-4" />}
            {activeTab === 'register' && <UserPlus className="w-4 h-4" />}
            {activeTab === 'claim-admin' && <ShieldCheck className="w-4 h-4" />}
            <span>
              {isSubmitting
                ? 'Memproses...'
                : activeTab === 'login'
                ? 'Masuk ke CloudStore'
                : activeTab === 'register'
                ? 'Buat Akun Customer'
                : 'Aktifkan Akun Admin'}
            </span>
          </button>

          {activeTab === 'login' && !adminClaimed && (
            <p className="text-xs text-slate-500 text-center">
              Belum memiliki akun Admin?{' '}
              <button
                type="button"
                onClick={() => resetForm('claim-admin')}
                className="font-semibold text-slate-900 underline underline-offset-2 cursor-pointer"
              >
                Aktivasi Admin pertama di sini
              </button>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
