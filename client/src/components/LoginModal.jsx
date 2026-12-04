import { useState } from 'react';
import { X, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginModal() {
  const { loginModalOpen, setLoginModalOpen, login } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('gpmsadmin');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loginModalOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message || 'Gagal login');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-emerald-400/25 bg-[#091c14] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-400" />
            <h2 id="login-title" className="text-lg font-bold text-emerald-50">
              Login GPMS
            </h2>
          </div>
          <button
            type="button"
            aria-label="Tutup modal login"
            onClick={() => setLoginModalOpen(false)}
            className="rounded-lg p-1 text-emerald-200/70 hover:bg-emerald-400/10 hover:text-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-emerald-200/65">
          Masuk untuk mengontrol pompa, humidifier, dan mengelola tanaman.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="login-user" className="block text-xs font-medium text-emerald-200/80">
              Username
            </label>
            <input
              id="login-user"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1 w-full rounded-xl border border-emerald-400/25 bg-[#06120d] px-3 py-2 text-sm text-emerald-50 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="block text-xs font-medium text-emerald-200/80">
              Password
            </label>
            <input
              id="login-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-emerald-400/25 bg-[#06120d] px-3 py-2 text-sm text-emerald-50 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-500 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {submitting ? 'Memproses...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}
