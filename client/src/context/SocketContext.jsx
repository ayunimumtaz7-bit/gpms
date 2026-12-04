import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api.js';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const [wsConnected, setWsConnected] = useState(false);
  const [plants, setPlants] = useState([]);
  const [devices, setDevices] = useState([]);
  const [thresholds, setThresholds] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [pumpEvents, setPumpEvents] = useState([]);
  const [latestReading, setLatestReading] = useState(null);
  const [settings, setSettings] = useState({
    reservoir: {
      capacity_liters: 20,
      remaining_liters: 15,
      flow_rate_ml_per_sec: 50,
      humidifier_auto_enabled: true,
    },
    relays: {
      relay1: { name: 'Pompa Air Mini', function: 'Penyiraman', locked: true },
      relay2: { name: 'USB Humidifier', function: 'Pengabut', locked: true },
      relay3: { name: 'Relay 3 (Cadangan)', function: 'Kipas / Exhaust', enabled: true },
      relay4: { name: 'Relay 4 (Cadangan)', function: 'Lampu Grow Light', enabled: true },
    },
  });
  const [commandsByChannel, setCommandsByChannel] = useState({});
  const [loading, setLoading] = useState(true);
  const reconnectTimer = useRef(null);

  const refreshAll = async () => {
    try {
      const [p, d, t, s, a, ev, latest] = await Promise.all([
        apiFetch('/api/plants'),
        apiFetch('/api/devices'),
        apiFetch('/api/thresholds'),
        apiFetch('/api/settings'),
        apiFetch('/api/alerts?active_only=true'),
        apiFetch('/api/pump-events?limit=30'),
        apiFetch('/api/readings/latest'),
      ]);
      setPlants(p);
      setDevices(d);
      setThresholds(t);
      if (s && Object.keys(s).length) setSettings((prev) => ({ ...prev, ...s }));
      setAlerts(a);
      setPumpEvents(ev);
      if (latest) setLatestReading(latest);
    } catch (err) {
      console.error('Gagal memuat data awal:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();

    let ws = null;
    let unmounted = false;

    const connectWs = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onopen = () => setWsConnected(true);

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const { event, data } = msg;

          if (event === 'snapshot') {
            if (data.plants) setPlants(data.plants);
            if (data.devices) setDevices(data.devices);
            if (data.latest) setLatestReading(data.latest);
            if (data.thresholds) setThresholds(data.thresholds);
            if (data.alerts) setAlerts(data.alerts);
            if (data.pump_events) setPumpEvents(data.pump_events);
            if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
            setLoading(false);
          } else if (event === 'telemetry') {
            if (data.reading) setLatestReading(data.reading);
            if (data.device) {
              setDevices((prev) => {
                const exists = prev.some((d) => d.id === data.device.id);
                return exists
                  ? prev.map((d) => (d.id === data.device.id ? { ...d, ...data.device } : d))
                  : [...prev, data.device];
              });
            }
            if (data.reservoir) {
              setSettings((prev) => ({ ...prev, reservoir: data.reservoir }));
            }
          } else if (event === 'device:status') {
            setDevices((prev) =>
              prev.map((d) => (d.id === data.id ? { ...d, ...data } : d))
            );
          } else if (event === 'device:mode') {
            setDevices((prev) =>
              prev.map((d) => (d.id === data.id ? { ...d, mode: data.mode } : d))
            );
          } else if (event === 'plants:update') {
            setPlants(data);
          } else if (event === 'settings:update') {
            setSettings((prev) => ({ ...prev, ...data }));
          } else if (event === 'command:update') {
            setCommandsByChannel((prev) => ({ ...prev, [data.channel]: data }));
          } else if (event === 'alert:new') {
            setAlerts((prev) => [data, ...prev.filter((a) => a.id !== data.id)]);
          }
        } catch {
          // Abaikan pesan WebSocket yang tidak valid
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!unmounted) {
          reconnectTimer.current = setTimeout(connectWs, 3000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connectWs();

    return () => {
      unmounted = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      ws?.close();
    };
  }, []);

  return (
    <SocketContext.Provider
      value={{
        wsConnected,
        loading,
        plants,
        devices,
        thresholds,
        setThresholds,
        alerts,
        setAlerts,
        pumpEvents,
        latestReading,
        settings,
        commandsByChannel,
        refreshAll,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocketData() {
  return useContext(SocketContext);
}
