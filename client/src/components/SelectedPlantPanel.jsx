import { Droplets, Thermometer, Wind, Gauge, Waves } from 'lucide-react';

export default function SelectedPlantPanel({
  plants,
  selectedPlant,
  onSelectPlant,
  latestReading,
  reservoir,
}) {
  const cap = Number(reservoir?.capacity_liters ?? 20);
  const rem = Number(reservoir?.remaining_liters ?? 15);

  const soil = latestReading ? `${Number(latestReading.soil_moisture).toFixed(1)}%` : '—';
  const temp = latestReading ? `${Number(latestReading.temperature).toFixed(1)}°C` : '—';
  const hum = latestReading ? `${Number(latestReading.humidity).toFixed(1)}%` : '—';
  const pumpOn = Boolean(latestReading?.pump_state);

  return (
    <aside className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md">
      <p className="text-[11px] font-semibold tracking-widest text-emerald-300/75 uppercase">
        SELECTED PLANT
      </p>

      {selectedPlant ? (
        <>
          <div className="mt-2 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-emerald-50">{selectedPlant.name}</h2>
              <p className="text-xs italic text-emerald-200/65">{selectedPlant.latin_name}</p>
            </div>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
              {selectedPlant.growth_stage}
            </span>
          </div>

          <dl className="mt-4 divide-y divide-emerald-400/10 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2 text-emerald-100/75">
                <Droplets className="h-4 w-4 text-emerald-400" />
                Soil moisture
              </dt>
              <dd className="font-semibold text-emerald-50">{soil}</dd>
            </div>

            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2 text-emerald-100/75">
                <Thermometer className="h-4 w-4 text-amber-300" />
                Air temperature
              </dt>
              <dd className="font-semibold text-emerald-50">{temp}</dd>
            </div>

            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2 text-emerald-100/75">
                <Wind className="h-4 w-4 text-sky-300" />
                Air humidity
              </dt>
              <dd className="font-semibold text-emerald-50">{hum}</dd>
            </div>

            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2 text-emerald-100/75">
                <Gauge className="h-4 w-4 text-emerald-300" />
                Pump reported
              </dt>
              <dd>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    pumpOn
                      ? 'bg-sky-400/20 text-sky-200 border border-sky-400/35'
                      : 'bg-emerald-950/70 text-emerald-200/70 border border-emerald-400/15'
                  }`}
                >
                  {pumpOn ? 'On' : 'Off'}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2 text-emerald-100/75">
                <Waves className="h-4 w-4 text-teal-300" />
                Reservoir estimate
              </dt>
              <dd className="font-semibold text-teal-200">
                {rem.toFixed(1)}/{cap} L
              </dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-emerald-400/15 pt-3.5">
            <p className="text-xs font-medium text-emerald-200/70">
              Shared readings from Cast bench
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {plants.map((p) => {
                const active = p.id === selectedPlant.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPlant(p.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      active
                        ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-100'
                        : 'border-emerald-400/15 bg-emerald-950/50 text-emerald-200/70 hover:bg-emerald-900/50'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm text-emerald-200/60">Belum ada tanaman di zona ini.</p>
      )}
    </aside>
  );
}
