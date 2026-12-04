import { useState } from 'react';
import { Power, Droplets, CloudFog, Cpu, Lock } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketData } from '../context/SocketContext.jsx';

export default function ControlPanel() {
  const { user, setLoginModalOpen } = useAuth();
  const { devices, latestReading, settings, commandsByChannel } = useSocketData();

  const [pumpDuration, setPumpDuration] = useState(8);
  const [humDuration, setHumDuration] = useState(15);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const device = devices[0];
  const deviceId = device?.id || 'esp32-01';
  const isAuto = (device?.mode || 'auto') === 'auto';

  const pumpOn = Boolean(latestReading?.pump_state ?? device?.pump_state);
  const humOn = Boolean(latestReading?.humidifier_state ?? device?.humidifier_state);
  const relay3On = Boolean(device?.relay3_state);
  const relay4On = Boolean(device?.relay4_state);

  const relaysCfg = settings?.relays || {};

  const requireLoginOrRun = async (fn) => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleMode = (mode) =>
    requireLoginOrRun(async () => {
      await apiFetch(`/api/devices/${deviceId}/mode`, {
        method: 'PUT',
        body: JSON.stringify({ mode }),
      });
    });

  const sendControl = (endpoint, state, durationSec = null) =>
    requireLoginOrRun(async () => {
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          device_id: deviceId,
          state: state.toLowerCase(),
          ...(state.toLowerCase() === 'on' ? { duration: Number(durationSec) } : {}),
        }),
      });
    });

  const renderCmdBadge = (channel) => {
    const cmd = commandsByChannel[channel];
    if (!cmd) return null;
    return (
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
          cmd.status === 'confirmed'
            ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/30'
            : 'bg-amber-400/15 text-amber-200 border border-amber-400/30 animate-pulse'
        }`}
      >
        {cmd.status}
      </span>
    );
  };

  return (
    <section className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold tracking-widest text-emerald-300/75 uppercase">
            KONTROL PERANGKAT
          </p>
          <h3 className="text-base font-semibold text-emerald-50">Greenhouse A</h3>
        </div>

        {/* Toggle Mode Otomatis / Manual */}
        <div
          role="group"
          aria-label="Mode kontrol perangkat"
          className="inline-flex rounded-xl border border-emerald-400/20 bg-[#06140e] p-1"
        >
          <button
            type="button"
            disabled={busy}
            onClick={() => toggleMode('auto')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              isAuto
                ? 'bg-emerald-500 text-emerald-950 shadow'
                : 'text-emerald-200/70 hover:text-emerald-100'
            }`}
          >
            Otomatis
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => toggleMode('manual')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              !isAuto
                ? 'bg-emerald-500 text-emerald-950 shadow'
                : 'text-emerald-200/70 hover:text-emerald-100'
            }`}
          >
            Manual
          </button>
        </div>
      </div>

      {!user && (
        <button
          type="button"
          onClick={() => setLoginModalOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200 hover:bg-amber-400/15"
        >
          <Lock className="h-3.5 w-3.5" />
          Login sebagai admin untuk mengubah mode atau menyalakan relay
        </button>
      )}

      {error && (
        <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {/* Relay 1: Pompa Air */}
        <div className="rounded-xl border border-emerald-400/15 bg-[#071811]/90 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Droplets className={`h-4 w-4 ${pumpOn ? 'text-sky-400' : 'text-emerald-400/60'}`} />
              <div>
                <p className="text-sm font-medium text-emerald-50">Pompa Air Mini (CH 1)</p>
                <p className="text-[11px] text-emerald-200/60">
                  {isAuto ? 'Otomatis (maks 20s per siklus)' : 'Kontrol manual (menimpa auto)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {renderCmdBadge('pump')}
              <button
                type="button"
                disabled={busy}
                onClick={() => sendControl('/api/pump', pumpOn ? 'off' : 'on', pumpDuration)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  pumpOn
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    : 'border border-emerald-400/30 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {pumpOn ? 'Matikan' : 'Nyalakan'}
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 border-t border-emerald-400/10 pt-2.5">
            <label htmlFor="pump-dur" className="text-xs text-emerald-200/75">
              Durasi
            </label>
            <input
              id="pump-dur"
              type="number"
              min={1}
              max={20}
              value={pumpDuration}
              onChange={(e) => setPumpDuration(e.target.value)}
              className="w-16 rounded-lg border border-emerald-400/25 bg-[#05110c] px-2 py-1 text-center text-xs text-emerald-50 focus:border-emerald-400 focus:outline-none"
            />
            <span className="text-xs text-emerald-200/75">detik (maks 20s)</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => sendControl('/api/pump', 'on', pumpDuration)}
              className="ml-auto rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
            >
              Siram
            </button>
          </div>
        </div>

        {/* Relay 2: Humidifier */}
        <div className="rounded-xl border border-emerald-400/15 bg-[#071811]/90 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudFog className={`h-4 w-4 ${humOn ? 'text-teal-300' : 'text-emerald-400/60'}`} />
              <div>
                <p className="text-sm font-medium text-emerald-50">USB Humidifier (CH 2)</p>
                <p className="text-[11px] text-emerald-200/60">Pengabut kelembaban udara</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {renderCmdBadge('humidifier')}
              <button
                type="button"
                disabled={busy}
                onClick={() => sendControl('/api/humidifier', humOn ? 'off' : 'on', humDuration)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  humOn
                    ? 'bg-teal-400 text-slate-950 hover:bg-teal-300'
                    : 'border border-emerald-400/30 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {humOn ? 'Matikan' : 'Nyalakan'}
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 border-t border-emerald-400/10 pt-2.5">
            <label htmlFor="hum-dur" className="text-xs text-emerald-200/75">
              Durasi
            </label>
            <input
              id="hum-dur"
              type="number"
              min={1}
              max={20}
              value={humDuration}
              onChange={(e) => setHumDuration(e.target.value)}
              className="w-16 rounded-lg border border-emerald-400/25 bg-[#05110c] px-2 py-1 text-center text-xs text-emerald-50 focus:border-emerald-400 focus:outline-none"
            />
            <span className="text-xs text-emerald-200/75">detik (maks 20s)</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => sendControl('/api/humidifier', 'on', humDuration)}
              className="ml-auto rounded-lg border border-teal-400/35 bg-teal-500/15 px-2.5 py-1 text-xs font-medium text-teal-200 hover:bg-teal-500/25"
            >
              Aktifkan
            </button>
          </div>
        </div>

        {/* Relay 3 & 4 Cadangan */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {[
            { key: 'relay3', state: relay3On, fallbackName: 'Relay 3' },
            { key: 'relay4', state: relay4On, fallbackName: 'Relay 4' },
          ].map(({ key, state, fallbackName }) => {
            const cfg = relaysCfg[key] || { name: fallbackName, function: 'Cadangan', enabled: true };
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/15 bg-[#071811]/90 p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-emerald-400/75" />
                    <p className="truncate text-xs font-semibold text-emerald-50">{cfg.name}</p>
                  </div>
                  <p className="truncate text-[11px] text-emerald-200/60">{cfg.function}</p>
                </div>
                <button
                  type="button"
                  disabled={busy || cfg.enabled === false}
                  onClick={() => sendControl(`/api/relay/${key}`, state ? 'off' : 'on', 10)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    state
                      ? 'bg-emerald-400 text-emerald-950'
                      : 'border border-emerald-400/25 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
                  }`}
                >
                  {state ? 'ON' : 'OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
