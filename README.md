# GPMS — Greenhouse Plant Management System (FastAPI + React)

Aplikasi web IoT full-stack untuk memantau kondisi greenhouse (suhu udara, kelembaban udara, kelembaban tanah) dan mengontrol penyiraman (pompa air) serta pengabutan (humidifier) secara **otomatis** maupun **manual** dengan aturan keselamatan di backend.

Proyek Final Mata Kuliah **Praktek Konsep Jaringan** — D3 Teknik Informatika PSDKU Lamongan, PENS.

---

## Arsitektur & Tech Stack

- **Backend (`/backend`)**: Python 3.11+, FastAPI, Uvicorn, Pydantic v2 (`pydantic-settings`), SQLAlchemy 2.0 (sinkron) + `psycopg2-binary` (tabel dibuat otomatis via `Base.metadata.create_all`), `paho-mqtt` (background thread `loop_start()`), WebSocket bawaan FastAPI (`/ws`), JWT (`python-jose` + `passlib[bcrypt]`).
- **Frontend (`/client`)**: React 19, Vite, Tailwind CSS, Recharts, WebSocket native (`/ws`).
- **Database & Broker (Docker)**: PostgreSQL 16 (`postgres:16-alpine`) dan Eclipse Mosquitto 2 (`eclipse-mosquitto:2`, port `1883` dengan autentikasi username/password). Tersedia fallback `DB_MODE=sqlite` bila Docker tidak berjalan.
- **Swagger / OpenAPI**: Tersedia otomatis di `http://localhost:8000/docs`.

---

## Cara Menjalankan (Development)

### 1. Jalankan PostgreSQL & Mosquitto di Docker
```bash
docker compose up -d db mqtt
docker compose ps
```
> Catatan: Port default host PostgreSQL di `.env` diset ke `5433` (memetakan `5433:5432`) agar tidak bentrok bila di laptop sudah terpasang PostgreSQL lokal pada port `5432`.

### 2. Salin `.env` dan install dependency
```bash
cp .env.example .env
pip install -r backend/requirements.txt
npm install
npm --prefix client install
```

### 3. Jalankan Backend (FastAPI) & Frontend (Vite)
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend FastAPI**: `http://localhost:8000`
- **Swagger Docs**: `http://localhost:8000/docs`

### Mode Produksi (Serve React dari FastAPI)
```bash
npm run build
npm start
```

---

## Akun Login Default

Endpoint baca-saja bersifat publik, sedangkan endpoint kontrol (`POST /api/pump`, `POST /api/humidifier`, `PUT /api/thresholds`, `PUT /api/alerts/{id}/ack`, `POST /api/settings/*`, CRUD `/api/plants`) wajib token JWT:
- **Username**: `admin`
- **Password**: `gpmsadmin`

---

## Variabel `.env`

| Variabel | Default | Keterangan |
|---|---|---|
| `BACKEND_PORT` | `8000` | Port server FastAPI |
| `DB_MODE` | `postgres` | `postgres` (Docker) atau `sqlite` (fallback tanpa Docker) |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | `127.0.0.1`, `5433`, `gpms`, ... | Koneksi PostgreSQL |
| `MQTT_HOST`, `MQTT_PORT` | `localhost`, `1883` | Host & port broker Mosquitto |
| `MQTT_USERNAME`, `MQTT_PASSWORD` | `gpms_mqtt`, `gpms_mqtt_secret` | Kredensial login Mosquitto |
| `DEVICE_ID` | `esp32-01` | ID perangkat utama |
| `SIMULATOR` | `true` | `true` = simulator aktif; `false` = nonaktif |
| `HUMIDIFIER_AUTO_ENABLED` | `true` | Aktif/nonaktifkan kontrol otomatis humidifier |
| `RETENTION_DAYS` | `30` | Job harian menghapus `readings` lebih tua dari N hari |
| `JWT_SECRET` | — | Secret key JWT |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | `admin` / `gpmsadmin` | Akun admin default |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | *(kosong)* | Opsional notifikasi alert ke Telegram |

---

## Mematikan Simulator & Menyambungkan ESP32 Asli

- Saat `SIMULATOR=true`, simulator internal terhubung ke Mosquitto sebagai `esp32-01`, mem-publish telemetry setiap 3 detik, dan merespons topik `command`.
- Begitu ESP32 asli mengirim telemetry ke `greenhouse/esp32-01/telemetry` (tanpa field `"sim": true`), simulator **otomatis berhenti** untuk `device_id` tersebut dan badge UI berubah dari **Seed simulation** menjadi **Live · ESP32**.
- Untuk mematikan simulator secara permanen, set `SIMULATOR=false` di `.env`.

---

## Aturan Kontrol Otomatis (mode `auto`)

Dievaluasi di backend setiap telemetry masuk (±3 detik). Nilai ambang bisa diubah dari halaman Plants (default Pakcoy).

| Aktuator | Menyala saat | Durasi | Mati lebih awal saat |
|---|---|---|---|
| Pompa (relay 1) | soil < `soil_min` (60%) | 8 detik | soil ≥ `soil_max` (80%) |
| Humidifier (relay 2) | kelembaban udara < `hum_min` (60%) | 15 detik | — (habis durasi) |
| Kipas (relay 3) | suhu > `temp_max` (30°C) | 20 detik | suhu ≤ `temp_max` − 1°C |

Berlaku untuk semua aktuator: durasi maksimal 20 detik per perintah dan kontrol manual menunda aturan otomatis selama durasi manualnya berjalan. Tidak ada jeda (*cooldown*): selama kondisi masih terpenuhi, aktuator langsung dinyalakan lagi begitu durasinya habis.

---

## Kontrak Topik MQTT (`device_id` default: `esp32-01`)

| Topik | Arah | Format Payload |
|---|---|---|
| `greenhouse/{device_id}/telemetry` | ESP32 → Backend | `{"temp":28.5,"hum":65,"soil":42,"pump":false,"humidifier":false,"rssi":-60,"soil_raw":2100}` |
| `greenhouse/{device_id}/command` | Backend → ESP32 | `{"pump":"on","duration":8}` / `{"pump":"off"}` / `{"humidifier":"on","duration":15}` |
| `greenhouse/{device_id}/status` | ESP32 → Backend (LWT, retained) | `online` atau `offline` |

---

## Daftar Endpoint REST API & WebSocket

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/health` | Publik | Status server, koneksi DB, dan koneksi MQTT |
| `POST /api/auth/login` | Publik | Login dan dapatkan JWT `access_token` |
| `GET /api/readings?range=1h\|24h\|7d` | Publik | Data riwayat sensor (`from` & `to` juga didukung) |
| `GET /api/readings/latest` | Publik | Pembacaan sensor terbaru |
| `GET /api/readings/export.csv` | Publik | Unduh data sensor dalam format CSV |
| `POST /api/pump` | JWT | Kontrol pompa (`{"state":"on\|off","duration":8}`, maks 20s) |
| `POST /api/humidifier` | JWT | Kontrol humidifier (pola sama, maks 20s) |
| `GET/PUT /api/thresholds` | Publik / JWT | Lihat & ubah threshold (default Pakcoy: soil 60–80, temp 18–30, hum 60) |
| `GET /api/alerts`, `PUT /api/alerts/{id}/ack` | Publik / JWT | Daftar alert & acknowledge alert |
| `GET /api/pump-events` | Publik | Riwayat kejadian penyiraman (`auto` / `manual`) |
| `GET /api/devices`, `PUT /api/devices/{id}/mode` | Publik / JWT | Daftar perangkat, topik MQTT, & mode `auto`/`manual` |
| `GET/PUT /api/settings`, `POST /api/settings/refill` | Publik / JWT | Pengaturan reservoir (20 L) & refill |
| `POST /api/settings/calibrate-pump` | JWT | Kalibrasi debit pompa (`{"ml":150}`) |
| `GET/POST/PUT/DELETE /api/plants` | Publik / JWT | Manajemen daftar tanaman |
| `WS /ws` | Publik | Mendorong `snapshot`, `telemetry`, `device:status`, `command:update`, `alert:new` |
