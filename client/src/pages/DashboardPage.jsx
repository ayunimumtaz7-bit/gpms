import { useEffect, useState } from 'react';
import { Wifi, WifiOff, Clock, Waves } from 'lucide-react';
import { useSocketData } from '../context/SocketContext.jsx';
import IsometricGarden from '../components/IsometricGarden.jsx';
import SelectedPlantPanel from '../components/SelectedPlantPanel.jsx';
import ControlPanel from '../components/ControlPanel.jsx';
import AlertBanner from '../components/AlertBanner.jsx';

export default function DashboardPage() {
  const { plants, devices, latestReading, settings, loading } = useSocketData();
  const [selectedPlantId, setSelectedPlantId] = useState(null);

  useEffect(() => {
    if (plants.length && !plants.some((p) => p.id === selectedPlantId)) {
      setSelectedPlantId(plants[0].id);
    }
  }, [plants, selectedPlantId]);

  const selectedPlant = plants.find((p) => p.id === selectedPlantId) || plants[0] || null;
  const device = devices[0] || null;
  const reservoir = settings?.reservoir || { capacity_liters: 20, remaining_liters: 15 };

  const lastUpdateStr = latestReading?.timestamp
    ? new Date(latestReading.timestamp).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  if (loading && !plants.length) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-emerald-200/70">
        Memuat data greenhouse...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AlertBanner />

      {/* Kartu ringkasan status */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/75 px-4 py-3 backdrop-blur">
          {device?.online ? (
            <Wifi className="h-5 w-5 text-emerald-400" />
          ) : (
            <WifiOff className="h-5 w-5 text-rose-400" />
          )}
          <div>
            <p className="text-[11px] text-emerald-200/60">Status Perangkat</p>
            <p className="text-sm font-semibold text-emerald-50">
              {device?.online ? 'Online' : 'Offline'}{' '}
              <span className="text-xs font-normal text-emerald-200/60">
                ({device?.id || 'esp32-01'})
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/75 px-4 py-3 backdrop-blur">
          <Clock className="h-5 w-5 text-sky-300" />
          <div>
            <p className="text-[11px] text-emerald-200/60">Update Terakhir</p>
            <p className="text-sm font-semibold text-emerald-50">{lastUpdateStr}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/75 px-4 py-3 backdrop-blur">
          <Waves className="h-5 w-5 text-teal-300" />
          <div>
            <p className="text-[11px] text-emerald-200/60">Sisa Reservoir</p>
            <p className="text-sm font-semibold text-teal-200">
              {Number(reservoir.remaining_liters ?? 15).toFixed(1)} / {reservoir.capacity_liters ?? 20} L
            </p>
          </div>
        </div>
      </div>

      {/* Layout utama 2 kolom seperti prototype */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 xl:col-span-8">
          <IsometricGarden
            plants={plants}
            selectedPlantId={selectedPlant?.id}
            onSelectPlant={setSelectedPlantId}
            pumpOn={Boolean(latestReading?.pump_state)}
            humidifierOn={Boolean(latestReading?.humidifier_state)}
            reservoir={reservoir}
          />
        </div>

        <div className="space-y-4 lg:col-span-5 xl:col-span-4">
          <SelectedPlantPanel
            plants={plants}
            selectedPlant={selectedPlant}
            onSelectPlant={setSelectedPlantId}
            latestReading={latestReading}
            reservoir={reservoir}
          />
          <ControlPanel />
        </div>
      </div>
    </div>
  );
}
