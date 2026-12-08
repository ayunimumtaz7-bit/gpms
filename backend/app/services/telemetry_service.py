import logging
from datetime import datetime, timedelta, timezone
import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Alert, Device, Reading, Threshold
from app.services.control_service import (
    DEFAULT_AUTO_DURATION_SEC,
    confirm_pending_from_telemetry,
    is_manual_override_active,
    send_control_command,
)
from app.services.seed_service import get_setting_dict
from app.services.ws_manager import ws_manager

logger = logging.getLogger("gpms.telemetry")

FAN_HYSTERESIS_C = 1.0  # kipas mati otomatis saat suhu <= temp_max - 1°C

# Callback untuk menghentikan simulator bila perangkat asli mengirim data
_stop_sim_fn = None


def register_simulator_stopper(fn) -> None:
    global _stop_sim_fn
    _stop_sim_fn = fn


def _send_telegram(message: str) -> None:
    """Kirim notifikasi Telegram opsional jika token dan chat_id terisi."""
    if not settings.telegram_bot_token or not settings.telegram_chat_id:
        return
    try:
        url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
        httpx.post(
            url,
            json={"chat_id": settings.telegram_chat_id, "text": f"[GPMS] {message}"},
            timeout=4.0,
        )
    except Exception as exc:
        logger.warning("Gagal kirim Telegram: %s", exc)


def create_alert_if_absent(
    db: Session, device_id: str, alert_type: str, value: float | None, message: str
) -> None:
    """Satu alert aktif per jenis agar tidak membanjiri pengguna."""
    existing = (
        db.query(Alert)
        .filter(
            Alert.device_id == device_id,
            Alert.type == alert_type,
            Alert.acknowledged == False,  # noqa: E712
        )
        .first()
    )
    if existing:
        return

    alert = Alert(
        device_id=device_id,
        type=alert_type,
        value=value,
        message=message,
        acknowledged=False,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)

    alert_dict = {
        "id": alert.id,
        "device_id": alert.device_id,
        "type": alert.type,
        "value": alert.value,
        "message": alert.message,
        "created_at": alert.created_at.isoformat(),
        "acknowledged": alert.acknowledged,
    }
    ws_manager.broadcast_threadsafe("alert:new", alert_dict)
    _send_telegram(message)


def process_telemetry_payload(db: Session, device_id: str, payload: dict) -> None:
    """Simpan telemetry, konfirmasi command, jalankan auto-control, dan cek alert."""
    is_sim = bool(payload.get("sim", False))
    if not is_sim and _stop_sim_fn:
        _stop_sim_fn(device_id)

    temp = float(payload["temp"])
    hum = float(payload["hum"])
    soil = float(payload["soil"])
    pump = bool(payload.get("pump", False))
    humidifier = bool(payload.get("humidifier", False))
    fan = bool(payload.get("relay3", False))  # relay3 = kipas
    rssi = payload.get("rssi")
    soil_raw = payload.get("soil_raw")

    now = datetime.now(timezone.utc)

    # Update status perangkat
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        device = Device(id=device_id, name=f"ESP32 ({device_id})")
        db.add(device)

    device.online = True
    device.last_seen = now
    if rssi is not None:
        device.rssi = int(rssi)
    device.pump_state = pump
    device.humidifier_state = humidifier
    device.relay3_state = fan
    device.is_simulated = is_sim

    reading = Reading(
        device_id=device_id,
        temperature=temp,
        humidity=hum,
        soil_moisture=soil,
        soil_raw=int(soil_raw) if soil_raw is not None else None,
        pump_state=pump,
        humidifier_state=humidifier,
        rssi=int(rssi) if rssi is not None else None,
        is_simulated=is_sim,
        timestamp=now,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    db.refresh(device)

    # Konfirmasi command pending jika status relay di telemetry sudah sesuai
    confirm_pending_from_telemetry(device_id, pump, humidifier, fan)

    # Evaluasi mode otomatis di backend
    threshold = db.query(Threshold).filter(Threshold.device_id == device_id).first()
    reservoir = get_setting_dict(db, "reservoir", {
        "capacity_liters": 20.0,
        "remaining_liters": 15.0,
        "flow_rate_ml_per_sec": 50.0,
        "humidifier_auto_enabled": settings.humidifier_auto_enabled,
    })

    if device.mode == "auto" and threshold:
        _evaluate_auto_control(db, device_id, soil, hum, temp, pump, humidifier, fan, threshold, reservoir)

    # Evaluasi alert (1 alert aktif per jenis)
    if threshold:
        if soil < threshold.soil_min:
            create_alert_if_absent(
                db, device_id, "dry_soil", soil,
                f"Soil moisture rendah ({soil:.1f}% < {threshold.soil_min:.0f}%)."
            )
        if temp > threshold.temp_max:
            create_alert_if_absent(
                db, device_id, "temp_high", temp,
                f"Suhu terlalu tinggi ({temp:.1f}°C > {threshold.temp_max:.0f}°C)."
            )
        elif temp < threshold.temp_min:
            create_alert_if_absent(
                db, device_id, "temp_low", temp,
                f"Suhu terlalu rendah ({temp:.1f}°C < {threshold.temp_min:.0f}°C)."
            )

    cap = float(reservoir.get("capacity_liters", 20.0))
    rem = float(reservoir.get("remaining_liters", 15.0))
    if cap > 0 and (rem / cap) * 100.0 < 20.0:
        create_alert_if_absent(
            db, device_id, "reservoir_low", rem,
            f"Reservoir hampir habis ({rem:.1f}/{cap:.0f} L). Segera isi ulang."
        )

    # Dorong data terbaru ke WebSocket /ws
    ws_manager.broadcast_threadsafe("telemetry", {
        "reading": {
            "id": reading.id,
            "device_id": reading.device_id,
            "temperature": reading.temperature,
            "humidity": reading.humidity,
            "soil_moisture": reading.soil_moisture,
            "soil_raw": reading.soil_raw,
            "pump_state": reading.pump_state,
            "humidifier_state": reading.humidifier_state,
            "rssi": reading.rssi,
            "is_simulated": reading.is_simulated,
            "timestamp": reading.timestamp.isoformat(),
        },
        "device": {
            "id": device.id,
            "name": device.name,
            "online": device.online,
            "last_seen": device.last_seen.isoformat() if device.last_seen else None,
            "rssi": device.rssi,
            "pump_state": device.pump_state,
            "humidifier_state": device.humidifier_state,
            "relay3_state": device.relay3_state,
            "is_simulated": device.is_simulated,
            "mode": device.mode,
        },
        "reservoir": reservoir,
    })


def _evaluate_auto_control(
    db: Session,
    device_id: str,
    soil: float,
    hum: float,
    temp: float,
    pump_on: bool,
    hum_on: bool,
    fan_on: bool,
    threshold: Threshold,
    reservoir: dict,
) -> None:
    # 1. Pompa otomatis (hormati override manual)
    if not is_manual_override_active(device_id, "pump"):
        if pump_on and soil >= threshold.soil_max:
            send_control_command(
                db, device_id, "pump", "off", None, source="auto",
                reason=f"Soil moisture mencapai {soil:.1f}% (>= {threshold.soil_max:.0f}%)"
            )
        elif not pump_on and soil < threshold.soil_min:
            dur = min(DEFAULT_AUTO_DURATION_SEC, threshold.max_pump_duration, 20)
            send_control_command(
                db, device_id, "pump", "on", dur, source="auto",
                reason=f"Soil moisture {soil:.1f}% < {threshold.soil_min:.0f}% (auto {dur}s)"
            )

    # 2. Humidifier otomatis (bisa dimatikan lewat setting)
    hum_auto_enabled = bool(reservoir.get("humidifier_auto_enabled", settings.humidifier_auto_enabled))
    if hum_auto_enabled and not is_manual_override_active(device_id, "humidifier"):
        if not hum_on and hum < threshold.hum_min:
            dur = min(15, threshold.max_pump_duration, 20)
            send_control_command(
                db, device_id, "humidifier", "on", dur, source="auto",
                reason=f"Kelembaban {hum:.1f}% < {threshold.hum_min:.0f}% (auto {dur}s)"
            )

    # 3. Kipas (relay3) otomatis saat suhu panas; histeresis 1°C agar tidak nyala-mati di sekitar batas
    if not is_manual_override_active(device_id, "relay3"):
        if fan_on and temp <= threshold.temp_max - FAN_HYSTERESIS_C:
            send_control_command(
                db, device_id, "relay3", "off", None, source="auto",
                reason=f"Suhu turun ke {temp:.1f}°C (<= {threshold.temp_max - FAN_HYSTERESIS_C:.0f}°C)"
            )
        elif not fan_on and temp > threshold.temp_max:
            dur = min(20, threshold.max_pump_duration)
            send_control_command(
                db, device_id, "relay3", "on", dur, source="auto",
                reason=f"Suhu {temp:.1f}°C > {threshold.temp_max:.0f}°C, kipas menyala (auto {dur}s)"
            )


def handle_device_status_message(db: Session, device_id: str, online: bool) -> None:
    device = db.query(Device).filter(Device.id == device_id).first()
    if not device:
        return
    device.online = online
    db.commit()
    ws_manager.broadcast_threadsafe("device:status", {
        "id": device.id,
        "online": device.online,
        "last_seen": device.last_seen.isoformat() if device.last_seen else None,
    })
    if not online:
        create_alert_if_absent(
            db, device_id, "device_offline", None,
            f"Perangkat {device_id} offline (status MQTT)."
        )


def check_offline_devices(db: Session) -> None:
    """Tandai perangkat offline jika tidak ada telemetry > 30 detik."""
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=30)
    devices = db.query(Device).filter(Device.online == True).all()  # noqa: E712
    for dev in devices:
        if dev.last_seen:
            last = dev.last_seen if dev.last_seen.tzinfo else dev.last_seen.replace(tzinfo=timezone.utc)
            if last < cutoff:
                dev.online = False
                db.commit()
                ws_manager.broadcast_threadsafe("device:status", {
                    "id": dev.id,
                    "online": False,
                    "last_seen": dev.last_seen.isoformat(),
                })
                create_alert_if_absent(
                    db, dev.id, "device_offline", None,
                    f"Perangkat {dev.id} offline (tanpa telemetry > 30 detik)."
                )
