import json
import math
import random
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.config import settings
from app.models import Device, Plant, Reading, Setting, Threshold, User


def get_setting_dict(db: Session, key: str, default: dict) -> dict:
    row = db.query(Setting).filter(Setting.key == key).first()
    if not row:
        return dict(default)
    try:
        return json.loads(row.value_json)
    except Exception:
        return dict(default)


def set_setting_dict(db: Session, key: str, value: dict) -> dict:
    row = db.query(Setting).filter(Setting.key == key).first()
    raw = json.dumps(value)
    if row:
        row.value_json = raw
    else:
        row = Setting(key=key, value_json=raw)
        db.add(row)
    db.commit()
    return value


def seed_initial_data(db: Session) -> None:
    """Isi data awal (admin, device, 2 Pakcoy, threshold, reservoir, riwayat 24 jam)."""
    if db.query(User).count() > 0:
        return

    # 1. Akun admin dari .env
    admin = User(
        username=settings.admin_username,
        password_hash=hash_password(settings.admin_password),
        role="admin",
    )
    db.add(admin)

    # 2. Perangkat default esp32-01
    dev = Device(
        id=settings.device_id,
        name="ESP32 Greenhouse A",
        online=True,
        last_seen=datetime.now(timezone.utc),
        rssi=-58,
        pump_state=False,
        humidifier_state=False,
        is_simulated=settings.simulator,
        mode="auto",
    )
    db.add(dev)

    # 3. Threshold default Pakcoy
    thresh = Threshold(
        device_id=settings.device_id,
        soil_min=60.0,
        soil_max=80.0,
        temp_min=18.0,
        temp_max=30.0,
        hum_min=60.0,
        max_pump_duration=20,
        cooldown_minutes=1 if settings.demo_mode else 10,
    )
    db.add(thresh)

    # 4. Dua tanaman Pakcoy
    db.add_all([
        Plant(
            name="Pakcoy A",
            latin_name="Brassica rapa subsp. chinensis",
            growth_stage="Vegetative",
            device_id=settings.device_id,
        ),
        Plant(
            name="Pakcoy B",
            latin_name="Brassica rapa subsp. chinensis",
            growth_stage="Vegetative",
            device_id=settings.device_id,
        ),
    ])

    # 5. Settings reservoir & relay cadangan
    set_setting_dict(db, "reservoir", {
        "capacity_liters": 20.0,
        "remaining_liters": 15.0,
        "flow_rate_ml_per_sec": 50.0,
        "humidifier_auto_enabled": settings.humidifier_auto_enabled,
    })
    set_setting_dict(db, "relays", {
        "relay1": {"name": "Pompa Air Mini", "function": "Penyiraman", "locked": True},
        "relay2": {"name": "USB Humidifier", "function": "Pengabut", "locked": True},
        "relay3": {"name": "Relay 3 (Cadangan)", "function": "Kipas / Exhaust", "enabled": True},
        "relay4": {"name": "Relay 4 (Cadangan)", "function": "Lampu Grow Light", "enabled": True},
    })

    # 6. Riwayat 24 jam terakhir (tiap 15 menit = 96 titik)
    now = datetime.now(timezone.utc)
    points = 96
    readings = []
    for i in range(points, 0, -1):
        ts = now - timedelta(minutes=i * 15)
        wave = math.sin(((points - i) / points) * math.pi * 2)
        soil = round(max(25.0, min(90.0, 48.0 + math.sin(i * 0.25) * 8.0)), 1)
        temp = round(26.0 + wave * 2.5 + random.uniform(-0.3, 0.3), 1)
        hum = round(max(45.0, min(90.0, 68.0 - wave * 6.0 + random.uniform(-1.0, 1.0))), 1)
        readings.append(Reading(
            device_id=settings.device_id,
            temperature=temp,
            humidity=hum,
            soil_moisture=soil,
            soil_raw=int(2900 - soil * 16),
            pump_state=(i % 12 == 0),
            humidifier_state=(hum < 62.0),
            rssi=-58 - (i % 5),
            is_simulated=True,
            timestamp=ts,
        ))
    db.add_all(readings)
    db.commit()
