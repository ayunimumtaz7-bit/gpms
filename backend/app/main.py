import asyncio
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import ROOT_DIR, settings
from app.database import Base, SessionLocal, engine
from app.models import Alert, Device, Plant, PumpEvent, Reading, Threshold
from app.mqtt_client import start_mqtt_client, stop_mqtt_client
from app.routers import (
    alerts,
    auth,
    control,
    devices,
    health,
    plants,
    readings,
    settings as settings_router,
    thresholds,
)
from app.services.seed_service import get_setting_dict, seed_initial_data
from app.services.telemetry_service import check_offline_devices
from app.services.ws_manager import ws_manager
from app.simulator import start_simulator, stop_simulator

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("gpms.main")


async def _background_maintenance():
    """Watchdog perangkat offline (>30s) & job retensi harian (>30 hari)."""
    last_retention_run = 0.0
    while True:
        await asyncio.sleep(5)
        db = SessionLocal()
        try:
            check_offline_devices(db)
            now_ts = asyncio.get_running_loop().time()
            # Jalankan retensi sekali tiap 24 jam (atau saat baru mulai)
            if now_ts - last_retention_run >= 86400 or last_retention_run == 0.0:
                last_retention_run = now_ts
                cutoff = datetime.now(timezone.utc) - timedelta(days=settings.retention_days)
                deleted = db.query(Reading).filter(Reading.timestamp < cutoff).delete()
                if deleted:
                    db.commit()
                    logger.info("Retensi data: %d baris readings > %d hari dihapus.", deleted, settings.retention_days)
        except Exception as exc:
            logger.error("Maintenance loop error: %s", exc)
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Buat tabel dengan create_all & seed data awal
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()

    # 2. Simpan event loop untuk bridge thread paho-mqtt -> WebSocket
    ws_manager.set_loop(asyncio.get_running_loop())

    # 3. Mulai MQTT client & Simulator
    start_mqtt_client()
    start_simulator()
    maint_task = asyncio.create_task(_background_maintenance())
    logger.info("GPMS FastAPI backend siap di port %d (Swagger: /docs)", settings.backend_port)

    yield

    # Shutdown bersih
    maint_task.cancel()
    stop_simulator()
    stop_mqtt_client()


app = FastAPI(
    title="GPMS — Greenhouse Plant Management System API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.client_origin, "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Daftarkan semua router REST API
app.include_router(auth.router)
app.include_router(readings.router)
app.include_router(control.router)
app.include_router(thresholds.router)
app.include_router(alerts.router)
app.include_router(devices.router)
app.include_router(plants.router)
app.include_router(settings_router.router)
app.include_router(health.router)


def _build_snapshot() -> dict:
    db = SessionLocal()
    try:
        plants_list = [
            {
                "id": p.id,
                "name": p.name,
                "latin_name": p.latin_name,
                "growth_stage": p.growth_stage,
                "device_id": p.device_id,
            }
            for p in db.query(Plant).order_by(Plant.id.asc()).all()
        ]
        devices_list = [
            {
                "id": d.id,
                "name": d.name,
                "online": d.online,
                "last_seen": d.last_seen.isoformat() if d.last_seen else None,
                "rssi": d.rssi,
                "pump_state": d.pump_state,
                "humidifier_state": d.humidifier_state,
                "is_simulated": d.is_simulated,
                "mode": d.mode,
            }
            for d in db.query(Device).all()
        ]
        latest = (
            db.query(Reading)
            .filter(Reading.device_id == settings.device_id)
            .order_by(Reading.timestamp.desc())
            .first()
        )
        latest_dict = (
            {
                "id": latest.id,
                "device_id": latest.device_id,
                "temperature": latest.temperature,
                "humidity": latest.humidity,
                "soil_moisture": latest.soil_moisture,
                "soil_raw": latest.soil_raw,
                "pump_state": latest.pump_state,
                "humidifier_state": latest.humidifier_state,
                "rssi": latest.rssi,
                "is_simulated": latest.is_simulated,
                "timestamp": latest.timestamp.isoformat(),
            }
            if latest
            else None
        )
        thresh = db.query(Threshold).filter(Threshold.device_id == settings.device_id).first()
        thresh_dict = (
            {
                "device_id": thresh.device_id,
                "soil_min": thresh.soil_min,
                "soil_max": thresh.soil_max,
                "temp_min": thresh.temp_min,
                "temp_max": thresh.temp_max,
                "hum_min": thresh.hum_min,
                "max_pump_duration": thresh.max_pump_duration,
                "cooldown_minutes": thresh.cooldown_minutes,
            }
            if thresh
            else None
        )
        alerts_list = [
            {
                "id": a.id,
                "device_id": a.device_id,
                "type": a.type,
                "value": a.value,
                "message": a.message,
                "created_at": a.created_at.isoformat(),
                "acknowledged": a.acknowledged,
            }
            for a in db.query(Alert)
            .filter(Alert.acknowledged == False)  # noqa: E712
            .order_by(Alert.created_at.desc())
            .limit(20)
            .all()
        ]
        events_list = [
            {
                "id": e.id,
                "device_id": e.device_id,
                "channel": e.channel,
                "source": e.source,
                "started_at": e.started_at.isoformat(),
                "duration": e.duration,
                "reason": e.reason,
            }
            for e in db.query(PumpEvent).order_by(PumpEvent.started_at.desc()).limit(30).all()
        ]
        reservoir = get_setting_dict(db, "reservoir", {
            "capacity_liters": 20.0,
            "remaining_liters": 15.0,
            "flow_rate_ml_per_sec": 50.0,
            "humidifier_auto_enabled": settings.humidifier_auto_enabled,
        })
        relays = get_setting_dict(db, "relays", {
            "relay1": {"name": "Pompa Air Mini", "function": "Penyiraman", "locked": True},
            "relay2": {"name": "USB Humidifier", "function": "Pengabut", "locked": True},
            "relay3": {"name": "Relay 3 (Cadangan)", "function": "Kipas / Exhaust", "enabled": True},
            "relay4": {"name": "Relay 4 (Cadangan)", "function": "Lampu Grow Light", "enabled": True},
        })
        return {
            "plants": plants_list,
            "devices": devices_list,
            "latest": latest_dict,
            "thresholds": thresh_dict,
            "alerts": alerts_list,
            "pump_events": events_list,
            "settings": {"reservoir": reservoir, "relays": relays},
        }
    finally:
        db.close()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        snapshot = _build_snapshot()
        await websocket.send_text(json.dumps({"event": "snapshot", "data": snapshot}, default=str))
        while True:
            # Terima ping/pesan dari klien agar koneksi tetap aktif
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


# Sajikan build frontend React di produksi bila client/dist tersedia
CLIENT_DIST = Path(ROOT_DIR) / "client" / "dist"
if CLIENT_DIST.exists():
    assets_dir = CLIENT_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api") or full_path.startswith("ws") or full_path.startswith("docs"):
            return {"detail": "Not found"}
        return FileResponse(str(CLIENT_DIST / "index.html"))
