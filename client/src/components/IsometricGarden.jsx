import { useRef, useState } from 'react';
import { RotateCcw, Droplets, ZoomIn, ZoomOut } from 'lucide-react';

// Komponen Pakcoy isometrik (roset daun lebar + batang putih kehijauan)
function PakcoyPlant({ x, y, plant, selected, onSelect, pumpActive }) {
  return (
    <g
      transform={`translate(${x}, ${y})`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(plant.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(plant.id);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Pilih tanaman ${plant.name}`}
      className="cursor-pointer focus:outline-none"
    >
      {/* Sorotan saat dipilih */}
      {selected && (
        <ellipse
          cx="0"
          cy="14"
          rx="36"
          ry="19"
          fill="none"
          stroke="#6ee7b7"
          strokeWidth="2"
          strokeDasharray="4 3"
          opacity="0.9"
        />
      )}

      {/* Bayangan pot */}
      <ellipse cx="0" cy="17" rx="25" ry="12" fill="#03100a" opacity="0.55" />

      {/* Pot isometrik */}
      <path d="M-22,-4 L-17,14 C-10,20 10,20 17,14 L22,-4 Z" fill="#1e3a2f" stroke="#34d399" strokeOpacity="0.35" strokeWidth="1" />
      <ellipse cx="0" cy="-4" rx="22" ry="10" fill="#274b3d" stroke="#6ee7b7" strokeOpacity="0.4" strokeWidth="1" />
      {/* Tanah lembap */}
      <ellipse cx="0" cy="-4" rx="18" ry="7.5" fill={pumpActive ? '#2c1e16' : '#3d2a1e'} />

      {/* Tetesan air saat disiram */}
      {pumpActive && (
        <g fill="#38bdf8" opacity="0.85">
          <circle cx="-6" cy="-22" r="2.2" />
          <circle cx="5" cy="-16" r="2" />
          <circle cx="0" cy="-10" r="1.8" />
        </g>
      )}

      {/* Pangkal batang Pakcoy (putih kehijauan khas pakcoy) */}
      <path d="M-6,-4 C-8,-14 -4,-18 0,-18 C4,-18 8,-14 6,-4 Z" fill="#d9f99d" opacity="0.92" />
      <path d="M-11,-5 C-13,-13 -7,-16 -3,-13 L-1,-4 Z" fill="#ecfccb" opacity="0.9" />
      <path d="M11,-5 C13,-13 7,-16 3,-13 L1,-4 Z" fill="#ecfccb" opacity="0.9" />

      {/* Roset daun lebar Pakcoy */}
      {/* Daun belakang */}
      <ellipse cx="-12" cy="-21" rx="11" ry="7" transform="rotate(-22 -12 -21)" fill="#15803d" stroke="#4ade80" strokeOpacity="0.35" strokeWidth="0.8" />
      <ellipse cx="12" cy="-21" rx="11" ry="7" transform="rotate(22 12 -21)" fill="#15803d" stroke="#4ade80" strokeOpacity="0.35" strokeWidth="0.8" />
      <ellipse cx="0" cy="-26" rx="10" ry="8" fill="#166534" stroke="#4ade80" strokeOpacity="0.35" strokeWidth="0.8" />

      {/* Daun samping & depan */}
      <ellipse cx="-16" cy="-13" rx="11" ry="6.5" transform="rotate(-10 -16 -13)" fill="#22c55e" fillOpacity="0.88" />
      <ellipse cx="16" cy="-13" rx="11" ry="6.5" transform="rotate(10 16 -13)" fill="#22c55e" fillOpacity="0.88" />
      <ellipse cx="-6" cy="-15" rx="9" ry="6" transform="rotate(-15 -6 -15)" fill="#4ade80" fillOpacity="0.9" />
      <ellipse cx="6" cy="-15" rx="9" ry="6" transform="rotate(15 6 -15)" fill="#4ade80" fillOpacity="0.9" />
      {/* Daun inti muda di tengah */}
      <ellipse cx="0" cy="-18" rx="6.5" ry="5.5" fill="#86efac" fillOpacity="0.92" />

      {/* Label nama tanaman */}
      <g transform="translate(0, 32)">
        <rect
          x="-32"
          y="-10"
          width="64"
          height="18"
          rx="9"
          fill={selected ? '#10b981' : '#081b13'}
          fillOpacity={selected ? '0.95' : '0.85'}
          stroke="#6ee7b7"
          strokeOpacity={selected ? '0.9' : '0.3'}
        />
        <text
          x="0"
          y="2"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          fill={selected ? '#042f2e' : '#d1fae5'}
        >
          {plant.name}
        </text>
      </g>
    </g>
  );
}

export default function IsometricGarden({
  plants,
  selectedPlantId,
  onSelectPlant,
  pumpOn,
  humidifierOn,
  reservoir,
}) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [previewFlow, setPreviewFlow] = useState(false);
  const dragging = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });

  const flowActive = pumpOn || previewFlow;

  const cap = Number(reservoir?.capacity_liters ?? reservoir?.capacityLiters ?? 20);
  const rem = Number(reservoir?.remaining_liters ?? reservoir?.remainingLiters ?? 15);
  const fillRatio = Math.max(0.05, Math.min(1, rem / cap));
  const waterHeight = Math.round(52 * fillRatio);

  const handlePointerDown = (e) => {
    dragging.current = true;
    lastPos.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e) => {
    if (!dragging.current) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;
    lastPos.current = { x: e.clientX, y: e.clientY };
    setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
  };

  const handlePointerUp = () => {
    dragging.current = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((z) => Math.max(0.65, Math.min(1.8, Number((z + delta).toFixed(2)))));
  };

  const resetView = () => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  };

  // Hitung posisi pot Pakcoy di atas meja kayu isometrik
  const getPlantCoords = (idx, total) => {
    if (total <= 2) {
      return idx === 0 ? { x: 265, y: 245 } : { x: 355, y: 210 };
    }
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      x: 245 + col * 62 + row * 38,
      y: 250 - col * 24 + row * 26,
    };
  };

  return (
    <section className="relative flex flex-col overflow-hidden rounded-2xl border border-emerald-400/15 bg-[#081b13]/80 shadow-2xl backdrop-blur-md">
      {/* Header area kiri */}
      <div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
        <div>
          <p className="text-[11px] font-semibold tracking-widest text-emerald-300/75 uppercase">
            GARDEN VIEW
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-emerald-50">Greenhouse</h1>
          <p className="text-xs text-emerald-200/65">
            {plants.length} plants · 1 irrigation zone
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
            className="rounded-lg border border-emerald-400/20 bg-emerald-950/60 p-1.5 text-emerald-200 hover:bg-emerald-900/60"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
            className="rounded-lg border border-emerald-400/20 bg-emerald-950/60 p-1.5 text-emerald-200 hover:bg-emerald-900/60"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Kanvas SVG Isometrik */}
      <div
        className="relative h-[380px] w-full cursor-grab select-none active:cursor-grabbing sm:h-[430px]"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
      >
        <svg viewBox="0 0 600 400" className="h-full w-full">
          <defs>
            <linearGradient id="glassPane" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#0d9488" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="woodTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6f4b32" />
              <stop offset="100%" stopColor="#4f3320" />
            </linearGradient>
            <linearGradient id="tealWater" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5eead4" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          <g transform={`translate(${300 + pan.x}, ${200 + pan.y}) scale(${zoom}) translate(-300, -200)`}>
            {/* Grid lantai halus */}
            <polygon
              points="300,115 510,220 300,335 90,220"
              fill="#0a2318"
              stroke="#34d399"
              strokeOpacity="0.14"
              strokeWidth="1"
            />

            {/* Dinding kaca belakang greenhouse */}
            <polygon
              points="130,210 300,125 300,45 130,130"
              fill="url(#glassPane)"
              stroke="#6ee7b7"
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />
            <polygon
              points="300,125 470,210 470,130 300,45"
              fill="url(#glassPane)"
              stroke="#6ee7b7"
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />

            {/* Rangka atap miring isometrik */}
            <polygon
              points="130,130 300,45 385,88 215,173"
              fill="url(#glassPane)"
              stroke="#6ee7b7"
              strokeOpacity="0.25"
              strokeWidth="1"
            />
            <polygon
              points="300,45 470,130 385,173 215,88"
              fill="url(#glassPane)"
              stroke="#6ee7b7"
              strokeOpacity="0.2"
              strokeWidth="1"
            />

            {/* Meja / Lantai kayu Cast bench */}
            <polygon
              points="180,235 340,155 435,202 275,282"
              fill="url(#woodTop)"
              stroke="#8c6244"
              strokeWidth="1.2"
            />
            {/* Sisi tebal meja kayu */}
            <polygon points="180,235 275,282 275,296 180,249" fill="#3c2516" />
            <polygon points="275,282 435,202 435,216 275,296" fill="#2b1a0f" />
            {/* Garis papan kayu */}
            <line x1="212" y1="219" x2="307" y2="266" stroke="#3c2516" strokeOpacity="0.45" />
            <line x1="244" y1="203" x2="339" y2="250" stroke="#3c2516" strokeOpacity="0.45" />
            <line x1="276" y1="187" x2="371" y2="234" stroke="#3c2516" strokeOpacity="0.45" />

            {/* Tangki Reservoir Air Tosca / Teal */}
            <g transform="translate(135, 225)">
              {/* Bayangan tangki */}
              <ellipse cx="0" cy="34" rx="30" ry="13" fill="#03100a" opacity="0.55" />
              {/* Badan tangki luar */}
              <path
                d="M-26,-28 L-26,26 C-26,35 26,35 26,26 L26,-28 Z"
                fill="#0f3d36"
                fillOpacity="0.6"
                stroke="#2dd4bf"
                strokeOpacity="0.65"
                strokeWidth="1.4"
              />
              {/* Isi air dinamis */}
              <path
                d={`M-24,${26 - waterHeight} L-24,25 C-24,33 24,33 24,25 L24,${26 - waterHeight} Z`}
                fill="url(#tealWater)"
              />
              <ellipse
                cx="0"
                cy={26 - waterHeight}
                rx="24"
                ry="9"
                fill="#99f6e4"
                fillOpacity="0.7"
              />
              {/* Tutup atas tangki */}
              <ellipse
                cx="0"
                cy="-28"
                rx="26"
                ry="10"
                fill="#115e59"
                fillOpacity="0.45"
                stroke="#5eead4"
                strokeOpacity="0.75"
                strokeWidth="1.2"
              />
              <text
                x="0"
                y="49"
                textAnchor="middle"
                fontSize="9"
                fill="#99f6e4"
                opacity="0.85"
              >
                {rem.toFixed(1)}/{cap} L
              </text>
            </g>

            {/* Pipa irigasi dari tangki reservoir ke tanaman */}
            <path
              d="M160,242 L205,264 L265,234 L355,198"
              fill="none"
              stroke="#0f766e"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {flowActive && (
              <path
                d="M160,242 L205,264 L265,234 L355,198"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-water-flow"
              />
            )}

            {/* Render semua tanaman Pakcoy */}
            {plants.map((plant, idx) => {
              const pos = getPlantCoords(idx, plants.length);
              return (
                <PakcoyPlant
                  key={plant.id}
                  x={pos.x}
                  y={pos.y}
                  plant={plant}
                  selected={plant.id === selectedPlantId}
                  onSelect={onSelectPlant}
                  pumpActive={flowActive}
                />
              );
            })}

            {/* Efek kabut saat Humidifier ON */}
            {humidifierOn && (
              <g pointerEvents="none">
                <ellipse cx="290" cy="200" rx="28" ry="12" fill="#e0f2fe" className="animate-mist-1" />
                <ellipse cx="335" cy="182" rx="34" ry="14" fill="#bae6fd" className="animate-mist-2" />
                <ellipse cx="260" cy="215" rx="24" ry="10" fill="#e0f2fe" className="animate-mist-3" />
              </g>
            )}

            {/* Rangka kaca depan tipis */}
            <line x1="130" y1="210" x2="130" y2="130" stroke="#6ee7b7" strokeOpacity="0.3" />
            <line x1="470" y1="210" x2="470" y2="130" stroke="#6ee7b7" strokeOpacity="0.3" />
            <line x1="300" y1="300" x2="300" y2="215" stroke="#6ee7b7" strokeOpacity="0.18" />
          </g>
        </svg>

        {/* Tombol melayang di bawah tengah */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-2 px-3">
          <button
            type="button"
            onClick={resetView}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-[#061810]/90 px-3.5 py-1.5 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur transition hover:bg-emerald-900/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
            Reset view
          </button>
          <button
            type="button"
            onClick={() => setPreviewFlow((v) => !v)}
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              previewFlow
                ? 'border-sky-400/50 bg-sky-500/25 text-sky-100'
                : 'border-emerald-400/25 bg-[#061810]/90 text-emerald-100 hover:bg-emerald-900/70'
            }`}
          >
            <Droplets className="h-3.5 w-3.5 text-sky-300" />
            {previewFlow ? 'Stop preview' : 'Preview water flow'}
          </button>
        </div>
      </div>

      {/* Footer petunjuk interaksi */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/10 px-5 py-2.5 text-[11px] text-emerald-200/60">
        <span>Drag to pan · Scroll to zoom · Click a plant to inspect</span>
        <span>ESP32 · Soil moisture · DHT22</span>
      </div>
    </section>
  );
}
