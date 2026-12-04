import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useSocketData } from '../context/SocketContext.jsx';

const RANGES = [
  { id: '1h', label: '1 Jam' },
  { id: '24h', label: '24 Jam' },
  { id: '7d', label: '7 Hari' },
];

export default function HistoryPage() {
  const { pumpEvents } = useSocketData();
  const [range, setRange] = useState('24h');
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReadings = async (r = range) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/api/readings?range=${r}`);
      setReadings(
        data.map((item) => ({
          ...item,
          timeLabel: new Date(item.timestamp).toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReadings(range);
  }, [range]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-emerald-50">Riwayat Sensor & Pump Events</h1>
          <p className="text-xs text-emerald-200/65">
            Grafik soil moisture, suhu udara, dan kelembaban udara dari PostgreSQL / ESP32
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-emerald-400/20 bg-[#071811] p-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                  range === r.id
                    ? 'bg-emerald-500 text-emerald-950 font-semibold'
                    : 'text-emerald-200/70 hover:text-emerald-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadReadings(range)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-950/60 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-900/60"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat ulang
          </button>

          <a
            href={`/api/readings/export.csv?range=${range}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Grafik Garis */}
      <div className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
        <h2 className="mb-4 text-sm font-semibold text-emerald-100">
          Tren Lingkungan Greenhouse ({range})
        </h2>

        {loading ? (
          <div className="flex h-72 items-center justify-center text-sm text-emerald-200/60">
            Memuat grafik...
          </div>
        ) : readings.length === 0 ? (
          <div className="flex h-72 items-center justify-center text-sm text-emerald-200/60">
            Belum ada data sensor untuk rentang waktu ini.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={readings}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e4635" />
                <XAxis dataKey="timeLabel" stroke="#86efac" fontSize={11} minTickGap={24} />
                <YAxis stroke="#86efac" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#071811',
                    border: '1px solid rgba(52,211,153,0.3)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="soil_moisture"
                  name="Soil Moisture (%)"
                  stroke="#34d399"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="humidity"
                  name="Kelembaban Udara (%)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="temperature"
                  name="Suhu Udara (°C)"
                  stroke="#fbbf24"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Tabel Pump Events */}
      <div className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
        <h2 className="mb-3 text-sm font-semibold text-emerald-100">Riwayat Penyiraman & Relay</h2>
        {pumpEvents.length === 0 ? (
          <p className="text-xs text-emerald-200/60">Belum ada catatan penyiraman.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-emerald-400/15 text-emerald-200/70">
                <tr>
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Sumber</th>
                  <th className="py-2 pr-3">Durasi</th>
                  <th className="py-2">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-400/10 text-emerald-50/90">
                {pumpEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap py-2 pr-3 text-emerald-200/70">
                      {new Date(ev.started_at).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2 pr-3 font-medium uppercase text-emerald-300">
                      {ev.channel}
                    </td>
                    <td className="py-2 pr-3">
                      <span className="rounded-full border border-emerald-400/20 bg-emerald-950/70 px-2 py-0.5 text-[11px]">
                        {ev.source}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-semibold">{ev.duration} detik</td>
                    <td className="py-2 text-emerald-100/75">{ev.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
