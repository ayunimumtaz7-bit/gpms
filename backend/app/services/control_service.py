import threading
import time
import uuid
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Device, PumpEvent, Threshold
from app.services.seed_service import get_setting_dict, set_setting_dict
from app.services.ws_manager import ws_manager

MAX_PUMP_DURATION_SEC = 20  # Batas maksimum mutlak 20 detik
DEFAULT_AUTO_DURATION_SEC = 8

# Pelacakan perintah tertunda (pending -> confirmed) dan override manual
_lock = threading.Lock()
_pending_commands: dict[str, dict] = {}   # key: f"{device_id}:{channel}"
_manual_until: dict[str, float] = {}       # key: f"{device_id}:{channel}" -> monotonic timestamp
_last_auto_at: dict[str, float] = {}       # key: f"{device_id}:{channel}" -> monotonic timestamp

# Callback untuk publish MQTT (diisi oleh mqtt_client)
_mqtt_publish_fn = None


def register_mqtt_publisher(fn) -> None:
    global _mqtt_publish_fn
    _mqtt_publish_fn = fn


def is_manual_override_active(device_id: str, channel: str = "pump") -> bool:
    with _lock:
        until = _manual_until.get(f"{device_id}:{channel}", 0.0)
        return time.monotonic() < until


def get_last_auto_time(device_id: str, channel: str = "pump") -> float:
    with _lock:
        return _last_auto_at.get(f"{device_id}:{channel}", 0.0)


def mark_auto_time(device_id: str, channel: str = "pump") -> None:
    with _lock:
        _last_auto_at[f"{device_id}:{channel}"] = time.monotonic()


def get_cooldown_seconds(threshold: Threshold | None) -> int:
    if settings.demo_mode:
        return 60  # DEMO_MODE=true memakai cooldown 1 menit
    minutes = threshold.cooldown_minutes if threshold else 10
    return max(60, int(minutes) * 60)


def send_control_command(
    db: Session,
    device_id: str,
    channel: str,
    state: str,
    duration: int | None,
    source: str = "manual",
    reason: str = "",
) -> dict:
    """Validasi aturan keselamatan lalu kirim perintah ke ESP32 via MQTT."""
    norm_state = state.lower()
    if norm_state not in ("on", "off"):
        raise HTTPException(status_code=400, detail="State harus 'on' atau 'off'.")

    if channel not in ("pump", "humidifier", "relay3"):
        raise HTTPException(status_code=400, detail=f"Channel tidak dikenal: {channel}")

    # Aturan keselamatan 1: ON wajib menyertakan durasi & maks 20 detik
    if norm_state == "on":
        if duration is None:
            raise HTTPException(
                status_code=400,
                detail="Perintah ON wajib menyertakan durasi (1-20 detik).",
            )
        if duration < 1 or duration > MAX_PUMP_DURATION_SEC:
            raise HTTPException(
                status_code=400,
                detail=f"Durasi harus antara 1 sampai {MAX_PUMP_DURATION_SEC} detik (batas maksimum mutlak).",
            )
        threshold = db.query(Threshold).filter(Threshold.device_id == device_id).first()
        if threshold and duration > threshold.max_pump_duration:
            raise HTTPException(
                status_code=400,
                detail=f"Durasi melebihi batas threshold ({threshold.max_pump_duration} detik).",
            )

    # Catat override manual agar auto tidak memotong siram manual yang sedang berjalan
    if source == "manual":
        with _lock:
            key = f"{device_id}:{channel}"
            if norm_state == "on" and duration:
                _manual_until[key] = time.monotonic() + duration
            elif norm_state == "off":
                _manual_until[key] = 0.0

    cmd_id = uuid.uuid4().hex[:8]
    cmd_payload = {channel: norm_state}
    if norm_state == "on" and duration:
        cmd_payload["duration"] = int(duration)

    if _mqtt_publish_fn:
        _mqtt_publish_fn(device_id, cmd_payload)

    cmd_record = {
        "cmd_id": cmd_id,
        "device_id": device_id,
        "channel": channel,
        "state": norm_state.upper(),
        "duration": duration,
        "status": "pending",
        "source": source,
        "reason": reason or f"Kontrol {source} {channel} {norm_state.upper()}",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    with _lock:
        _pending_commands[f"{device_id}:{channel}"] = cmd_record

    # Catat PumpEvent & kurangi estimasi reservoir saat ON
    if norm_state == "on" and duration:
        ev = PumpEvent(
            device_id=device_id,
            channel=channel,
            source=source,
            started_at=datetime.now(timezone.utc),
            duration=int(duration),
            reason=cmd_record["reason"],
        )
        db.add(ev)

        if channel == "pump":
            res = get_setting_dict(db, "reservoir", {
                "capacity_liters": 20.0,
                "remaining_liters": 15.0,
                "flow_rate_ml_per_sec": 50.0,
            })
            used_liters = (int(duration) * float(res.get("flow_rate_ml_per_sec", 50.0))) / 1000.0
            res["remaining_liters"] = round(max(0.0, float(res.get("remaining_liters", 15.0)) - used_liters), 3)
            set_setting_dict(db, "reservoir", res)
            ws_manager.broadcast_threadsafe("settings:update", {"reservoir": res})

        db.commit()

    ws_manager.broadcast_threadsafe("command:update", cmd_record)
    return cmd_record


def confirm_pending_from_telemetry(
    device_id: str, pump_state: bool, humidifier_state: bool, fan_state: bool = False
) -> None:
    """Ubah status command dari pending -> confirmed saat telemetry cocok."""
    checks = [("pump", pump_state), ("humidifier", humidifier_state), ("relay3", fan_state)]
    confirmed_list = []
    with _lock:
        for ch, actual_on in checks:
            key = f"{device_id}:{ch}"
            cmd = _pending_commands.get(key)
            if not cmd or cmd["status"] != "pending":
                continue
            expected_on = cmd["state"] == "ON"
            if actual_on == expected_on:
                cmd["status"] = "confirmed"
                cmd["confirmed_at"] = datetime.now(timezone.utc).isoformat()
                confirmed_list.append(dict(cmd))

    for cmd in confirmed_list:
        ws_manager.broadcast_threadsafe("command:update", cmd)
        ws_manager.broadcast_threadsafe("pump:change", {
            "device_id": device_id,
            "channel": cmd["channel"],
            "state": cmd["state"],
        })
