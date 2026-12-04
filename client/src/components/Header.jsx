import { useEffect, useState } from 'react';
import { Sparkles, LogIn, LogOut, User, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketData } from '../context/SocketContext.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'history', label: 'History' },
  { id: 'plants', label: 'Plants' },
  { id: 'devices', label: 'Devices' },
];

function formatWibClock(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return `${get('day')} ${get('month')}, ${get('hour')}:${get('minute')} WIB`;
}

export default function Header({ activePage, onNavigate }) {
  const { user, logout, setLoginModalOpen } = useAuth();
  const { devices, latestReading } = useSocketData();
  const [now, setNow] = useState(() => new Date());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(id);
  }, []);

  const primaryDevice = devices[0];
  const isSimulated = latestReading
    ? latestReading.is_simulated
    : primaryDevice?.is_simulated ?? true;

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-400/15 bg-[#06130d]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Kiri: Logo & Subjudul */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-300 shadow-inner">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-emerald-50">GPMS</span>
            </div>
            <p className="text-xs text-emerald-200/65">Greenhouse plant management system</p>
          </div>
        </div>

        {/* Tengah: Navigasi Desktop */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  active
                    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30'
                    : 'text-emerald-100/70 hover:bg-emerald-400/10 hover:text-emerald-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Kanan: Badge sumber data, Jam WIB, Login */}
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              isSimulated
                ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                : 'border-emerald-400/35 bg-emerald-400/15 text-emerald-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSimulated ? 'bg-amber-300 animate-pulse' : 'bg-emerald-400 animate-pulse'
              }`}
            />
            {isSimulated ? 'Seed simulation' : 'Live · ESP32'}
          </span>

          <span className="hidden text-xs font-medium text-emerald-100/70 sm:inline">
            {formatWibClock(now)}
          </span>

          {user ? (
            <button
              type="button"
              onClick={logout}
              title={`Login sebagai ${user.username} — klik untuk keluar`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-100 transition hover:bg-emerald-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <User className="h-3.5 w-3.5 text-emerald-300" />
              <span className="hidden sm:inline">{user.username}</span>
              <LogOut className="h-3.5 w-3.5 opacity-75" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-100 transition hover:bg-emerald-500/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login</span>
            </button>
          )}

          <button
            type="button"
            aria-label="Menu navigasi"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-emerald-400/20 p-1.5 text-emerald-200 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Navigasi Mobile */}
      {mobileMenuOpen && (
        <nav className="flex flex-wrap gap-1.5 border-t border-emerald-400/15 px-4 py-2.5 md:hidden">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30'
                    : 'text-emerald-100/70 bg-emerald-950/40'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
