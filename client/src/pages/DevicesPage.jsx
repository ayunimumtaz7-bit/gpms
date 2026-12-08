import { useEffect, useState } from 'react';
import { Cpu, Save, Wifi, WifiOff } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketData } from '../context/SocketContext.jsx';

const PINOUT_ROWS = [
  { fn: 'DHT22 data', header: 'DHT22 / IN', gpio: 'GPIO32' },
  { fn: 'Soil moisture (analog, ADC1)', header: 'SOIL / IN', gpio: 'GPIO33' },
  { fn: 'Relay channel 1 (pompa)', header: 'RELAY1 / IN pertama', gpio: 'GPIO27' },
  { fn: 'Relay channel 2 (humidifier)', header: 'RELAY1 / IN kedua', gpio: 'GPIO13' },
  { fn: 'Relay channel 3 (kipas)', header: 'RELAY2 / IN1', gpio: 'GPIO25' },
];

const MQTT_TOPICS = [
  {
    topic: 'greenhouse/{device_id}/telemetry',
    dir: 'ESP32 → Backend',
    payload: '{"temp":28.5,"hum":65,"soil":42,"pump":false,"humidifier":false,"rssi":-60,"soil_raw":2100}',
  },
  {
    topic: 'greenhouse/{device_id}/command',
    dir: 'Backend → ESP32',
    payload: '{"pump":"on","duration":8} | {"pump":"off"} | {"humidifier":"on","duration":15}',
  },
  {
    topic: 'greenhouse/{device_id}/status',
    dir: 'ESP32 → Backend (LWT, retained)',
    payload: 'online | offline',
  },
];

export default function DevicesPage() {
  const { user, setLoginModalOpen } = useAuth();
  const { devices, settings } = useSocketData();

  const [relaysForm, setRelaysForm] = useState({
    relay3: { name: 'Kipas', function: 'Exhaust / Pendingin', enabled: true },
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (settings?.relays) {
      setRelaysForm({
        relay3: settings.relays.relay3 || relaysForm.relay3,
      });
    }
  }, [settings]);

  const ensureAuth = () => {
    if (!user) {
      setLoginModalOpen(true);
      return false;
    }
    return true;
  };

  const saveRelays = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    setMsg('');
    setErr('');
    try {
      await apiFetch('/api/settings/relays', {
        method: 'PUT',
        body: JSON.stringify(relaysForm),
      });
      setMsg('Konfigurasi kipas berhasil disimpan.');
    } catch (error) {
      setErr(error.message);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-emerald-50">Perangkat ESP32 & Wiring</h1>
        <p className="text-xs text-emerald-200/65">
          Status perangkat IoT, konfigurasi kipas, dan kontrak MQTT
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs text-emerald-100">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
          {err}
        </div>
      )}

      {/* Daftar Perangkat & Kipas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-100">
            <Cpu className="h-4 w-4 text-emerald-400" />
            Daftar Perangkat Terdaftar
          </h2>
          <div className="space-y-3">
            {devices.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl border border-emerald-400/15 bg-[#071811] p-4"
              >
                <div className="flex items-center gap-3">
                  {d.online ? (
                    <Wifi className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <WifiOff className="h-5 w-5 text-rose-400" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-emerald-50">
                      {d.name} <span className="text-xs text-emerald-300/70">({d.id})</span>
                    </p>
                    <p className="text-xs text-emerald-200/60">
                      Last seen:{' '}
                      {d.last_seen ? new Date(d.last_seen).toLocaleString('id-ID') : 'Belum pernah'}{' '}
                      · RSSI: {d.rssi ?? '—'} dBm
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    d.online
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-rose-400/20 text-rose-200'
                  }`}
                >
                  {d.online ? 'Online' : 'Offline'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={saveRelays}
          className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md"
        >
          <h2 className="text-sm font-semibold text-emerald-100">
            Konfigurasi Kipas (CH 3)
          </h2>
          <p className="mt-1 text-xs text-emerald-200/65">
            Ubah nama dan fungsi channel kipas di PCB (RELAY2 IN1) tanpa mengubah kode.
          </p>

          <div className="mt-3 space-y-3 text-xs">
            {['relay3'].map((key, idx) => (
              <div key={key} className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-emerald-200/70">
                    Nama Channel {idx + 3}
                  </label>
                  <input
                    type="text"
                    value={relaysForm[key].name}
                    onChange={(e) =>
                      setRelaysForm({
                        ...relaysForm,
                        [key]: { ...relaysForm[key], name: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-3 py-2 text-emerald-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-200/70">Fungsi</label>
                  <input
                    type="text"
                    value={relaysForm[key].function}
                    onChange={(e) =>
                      setRelaysForm({
                        ...relaysForm,
                        [key]: { ...relaysForm[key], function: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-3 py-2 text-emerald-50"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan Konfigurasi Relay
          </button>
        </form>
      </div>

      {/* Info Wiring PCB & Topik MQTT */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-emerald-100">
            Pemetaan Pin PCB "GREENHOUSE KELOMPOK 1" (ESP32 38-pin)
          </h2>
          <p className="mt-1 text-xs text-emerald-200/65">
            Semua modul disuplai +5V dari rail PCB, GND bersama. Relay umumnya active-LOW.
          </p>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="border-b border-emerald-400/15 text-emerald-200/70">
              <tr>
                <th className="py-2 pr-3">Fungsi</th>
                <th className="py-2 pr-3">Header PCB</th>
                <th className="py-2">GPIO ESP32</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-400/10 text-emerald-50/90">
              {PINOUT_ROWS.map((r) => (
                <tr key={r.gpio}>
                  <td className="py-2 pr-3">{r.fn}</td>
                  <td className="py-2 pr-3 text-emerald-200/80">{r.header}</td>
                  <td className="py-2 font-mono font-semibold text-emerald-300">{r.gpio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-emerald-100">
            Kontrak Topik MQTT (Mosquitto Port 1883)
          </h2>
          <p className="mt-1 text-xs text-emerald-200/65">
            Broker default <code className="text-emerald-300">mqtt://localhost:1883</code> dengan
            autentikasi username/password. Swagger API tersedia di{' '}
            <a href="http://localhost:8000/docs" target="_blank" rel="noreferrer" className="text-emerald-300 underline">
              /docs
            </a>.
          </p>
          <div className="mt-3 space-y-2 text-xs">
            {MQTT_TOPICS.map((t) => (
              <div
                key={t.topic}
                className="rounded-xl border border-emerald-400/15 bg-[#06120d] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <code className="font-semibold text-emerald-300">{t.topic}</code>
                  <span className="text-[10px] text-emerald-200/60">{t.dir}</span>
                </div>
                <pre className="mt-1 whitespace-pre-wrap break-all text-[11px] text-emerald-100/75">
                  {t.payload}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
