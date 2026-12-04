import { useEffect, useState } from 'react';
import { Plus, Trash2, Save, Sprout, Sliders } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketData } from '../context/SocketContext.jsx';

const EMPTY_PLANT = {
  name: '',
  latin_name: 'Brassica rapa subsp. chinensis',
  growth_stage: 'Vegetative',
};

export default function PlantsPage() {
  const { user, setLoginModalOpen } = useAuth();
  const { plants, thresholds, setThresholds } = useSocketData();

  const [newPlant, setNewPlant] = useState(EMPTY_PLANT);
  const [editing, setEditing] = useState({});
  const [threshForm, setThreshForm] = useState({
    device_id: 'esp32-01',
    soil_min: 60,
    soil_max: 80,
    temp_min: 18,
    temp_max: 30,
    hum_min: 60,
    max_pump_duration: 20,
    cooldown_minutes: 10,
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (thresholds) {
      setThreshForm({
        device_id: thresholds.device_id || 'esp32-01',
        soil_min: thresholds.soil_min ?? 60,
        soil_max: thresholds.soil_max ?? 80,
        temp_min: thresholds.temp_min ?? 18,
        temp_max: thresholds.temp_max ?? 30,
        hum_min: thresholds.hum_min ?? 60,
        max_pump_duration: thresholds.max_pump_duration ?? 20,
        cooldown_minutes: thresholds.cooldown_minutes ?? 10,
      });
    }
  }, [thresholds]);

  const ensureAuth = () => {
    if (!user) {
      setLoginModalOpen(true);
      return false;
    }
    return true;
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/plants', {
        method: 'POST',
        body: JSON.stringify(newPlant),
      });
      setNewPlant(EMPTY_PLANT);
      setMessage('Tanaman berhasil ditambahkan.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSavePlant = async (plant) => {
    if (!ensureAuth()) return;
    setError('');
    setMessage('');
    const draft = editing[plant.id] || plant;
    try {
      await apiFetch(`/api/plants/${plant.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: draft.name,
          latin_name: draft.latin_name,
          growth_stage: draft.growth_stage,
        }),
      });
      setMessage(`Data ${draft.name} disimpan.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (plant) => {
    if (!ensureAuth()) return;
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/plants/${plant.id}`, { method: 'DELETE' });
      setMessage(`Tanaman ${plant.name} dihapus.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    setError('');
    setMessage('');
    try {
      const updated = await apiFetch('/api/thresholds', {
        method: 'PUT',
        body: JSON.stringify({
          ...threshForm,
          soil_min: Number(threshForm.soil_min),
          soil_max: Number(threshForm.soil_max),
          temp_min: Number(threshForm.temp_min),
          temp_max: Number(threshForm.temp_max),
          hum_min: Number(threshForm.hum_min),
          max_pump_duration: Number(threshForm.max_pump_duration),
          cooldown_minutes: Number(threshForm.cooldown_minutes),
        }),
      });
      setThresholds(updated);
      setMessage('Threshold & aturan keselamatan berhasil diperbarui.');
    } catch (err) {
      setError(err.message);
    }
  };

  const updateDraft = (id, field, value) => {
    const base = plants.find((p) => p.id === id);
    setEditing((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || base), [field]: value },
    }));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-emerald-50">Manajemen Tanaman & Threshold</h1>
        <p className="text-xs text-emerald-200/65">
          Kelola tanaman Pakcoy dan ambang batas penyiraman otomatis untuk esp32-01
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs text-emerald-100">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Pengaturan Threshold Zona */}
      <form
        onSubmit={handleSaveThresholds}
        className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-100">
          <Sliders className="h-4 w-4 text-emerald-400" />
          Threshold Otomatis & Batas Keselamatan (esp32-01)
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <label className="block text-[11px] text-emerald-200/70">Soil Min (%)</label>
            <input
              type="number"
              value={threshForm.soil_min}
              onChange={(e) => setThreshForm({ ...threshForm, soil_min: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Soil Max (%)</label>
            <input
              type="number"
              value={threshForm.soil_max}
              onChange={(e) => setThreshForm({ ...threshForm, soil_max: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Temp Min (°C)</label>
            <input
              type="number"
              value={threshForm.temp_min}
              onChange={(e) => setThreshForm({ ...threshForm, temp_min: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Temp Max (°C)</label>
            <input
              type="number"
              value={threshForm.temp_max}
              onChange={(e) => setThreshForm({ ...threshForm, temp_max: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Hum Min (%)</label>
            <input
              type="number"
              value={threshForm.hum_min}
              onChange={(e) => setThreshForm({ ...threshForm, hum_min: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Max Durasi (s)</label>
            <input
              type="number"
              min={1}
              max={20}
              value={threshForm.max_pump_duration}
              onChange={(e) => setThreshForm({ ...threshForm, max_pump_duration: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Cooldown (mnt)</label>
            <input
              type="number"
              min={1}
              value={threshForm.cooldown_minutes}
              onChange={(e) => setThreshForm({ ...threshForm, cooldown_minutes: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-2.5 py-2 text-emerald-50"
            />
          </div>
        </div>
        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"
        >
          <Save className="h-3.5 w-3.5" />
          Simpan Threshold
        </button>
      </form>

      {/* Form tambah tanaman */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-100">
          <Plus className="h-4 w-4 text-emerald-400" />
          Tambah Tanaman Baru
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] text-emerald-200/70">Nama Tanaman</label>
            <input
              type="text"
              required
              placeholder="Contoh: Pakcoy C"
              value={newPlant.name}
              onChange={(e) => setNewPlant({ ...newPlant, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-3 py-2 text-xs text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Nama Latin</label>
            <input
              type="text"
              required
              value={newPlant.latin_name}
              onChange={(e) => setNewPlant({ ...newPlant, latin_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-3 py-2 text-xs text-emerald-50"
            />
          </div>
          <div>
            <label className="block text-[11px] text-emerald-200/70">Tahap Tumbuh</label>
            <select
              value={newPlant.growth_stage}
              onChange={(e) => setNewPlant({ ...newPlant, growth_stage: e.target.value })}
              className="mt-1 w-full rounded-xl border border-emerald-400/20 bg-[#06120d] px-3 py-2 text-xs text-emerald-50"
            >
              <option value="Seedling">Seedling</option>
              <option value="Vegetative">Vegetative</option>
              <option value="Harvest Ready">Harvest Ready</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"
            >
              Tambah Tanaman
            </button>
          </div>
        </div>
      </form>

      {/* Daftar tanaman */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {plants.map((plant) => {
          const draft = editing[plant.id] || plant;
          return (
            <div
              key={plant.id}
              className="rounded-2xl border border-emerald-400/15 bg-[#0a1f16]/80 p-5 shadow-xl backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-300">
                    <Sprout className="h-4 w-4" />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => updateDraft(plant.id, 'name', e.target.value)}
                      className="bg-transparent text-base font-bold text-emerald-50 focus:outline-none focus:underline"
                    />
                    <p className="text-xs italic text-emerald-200/60">{draft.latin_name}</p>
                  </div>
                </div>

                <select
                  value={draft.growth_stage}
                  onChange={(e) => updateDraft(plant.id, 'growth_stage', e.target.value)}
                  className="rounded-lg border border-emerald-400/25 bg-[#06120d] px-2.5 py-1 text-xs text-emerald-100"
                >
                  <option value="Seedling">Seedling</option>
                  <option value="Vegetative">Vegetative</option>
                  <option value="Harvest Ready">Harvest Ready</option>
                </select>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-emerald-400/10 pt-3">
                <button
                  type="button"
                  onClick={() => handleDelete(plant)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
                <button
                  type="button"
                  onClick={() => handleSavePlant(plant)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
