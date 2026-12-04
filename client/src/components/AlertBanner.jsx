import { AlertTriangle, Check } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketData } from '../context/SocketContext.jsx';

export default function AlertBanner() {
  const { user } = useAuth();
  const { alerts, setAlerts } = useSocketData();

  const activeAlerts = alerts.filter((a) => !a.acknowledged);
  if (!activeAlerts.length) return null;

  const ackAlert = async (id) => {
    try {
      await apiFetch(`/api/alerts/${id}/ack`, { method: 'PUT' });
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // Abaikan jika belum login
    }
  };

  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-2 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 backdrop-blur"
    >
      {activeAlerts.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>{a.message}</span>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => ackAlert(a.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-100 hover:bg-amber-400/25"
            >
              <Check className="h-3 w-3" />
              Ack
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
