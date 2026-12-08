from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
)
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    password_hash = Column(Text, nullable=False)
    role = Column(String(32), default="admin", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Plant(Base):
    __tablename__ = "plants"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    latin_name = Column(String(150), default="Brassica rapa subsp. chinensis", nullable=False)
    growth_stage = Column(String(64), default="Vegetative", nullable=False)
    device_id = Column(String(64), default="esp32-01", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Device(Base):
    __tablename__ = "devices"

    id = Column(String(64), primary_key=True)
    name = Column(String(100), nullable=False)
    online = Column(Boolean, default=False, nullable=False)
    last_seen = Column(DateTime(timezone=True), nullable=True)
    rssi = Column(Integer, nullable=True)
    pump_state = Column(Boolean, default=False, nullable=False)
    humidifier_state = Column(Boolean, default=False, nullable=False)
    relay3_state = Column(Boolean, default=False, nullable=False)
    relay4_state = Column(Boolean, default=False, nullable=False)  # tidak dipakai lagi; dibiarkan agar tabel lama (NOT NULL) tetap bisa di-insert
    is_simulated = Column(Boolean, default=True, nullable=False)
    mode = Column(String(16), default="auto", nullable=False)  # 'auto' | 'manual'


class Reading(Base):
    __tablename__ = "readings"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), nullable=False, index=True)
    temperature = Column(Float, nullable=False)
    humidity = Column(Float, nullable=False)
    soil_moisture = Column(Float, nullable=False)
    soil_raw = Column(Integer, nullable=True)
    pump_state = Column(Boolean, default=False, nullable=False)
    humidifier_state = Column(Boolean, default=False, nullable=False)
    rssi = Column(Integer, nullable=True)
    is_simulated = Column(Boolean, default=True, nullable=False)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        Index("idx_readings_device_timestamp", "device_id", "timestamp"),
    )


class Threshold(Base):
    __tablename__ = "thresholds"

    device_id = Column(String(64), primary_key=True)
    soil_min = Column(Float, default=60.0, nullable=False)
    soil_max = Column(Float, default=80.0, nullable=False)
    temp_min = Column(Float, default=18.0, nullable=False)
    temp_max = Column(Float, default=30.0, nullable=False)
    hum_min = Column(Float, default=60.0, nullable=False)
    max_pump_duration = Column(Integer, default=20, nullable=False)
    cooldown_minutes = Column(Integer, default=10, nullable=False)  # tidak dipakai lagi; dibiarkan agar tabel lama (NOT NULL) tetap bisa di-insert
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), nullable=False, index=True)
    type = Column(String(64), nullable=False)  # dry_soil | temp_high | temp_low | reservoir_low | device_offline
    value = Column(Float, nullable=True)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    acknowledged = Column(Boolean, default=False, nullable=False)


class PumpEvent(Base):
    __tablename__ = "pump_events"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), nullable=False, index=True)
    channel = Column(String(32), default="pump", nullable=False)
    source = Column(String(16), nullable=False)  # 'auto' | 'manual'
    started_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    duration = Column(Integer, nullable=False)
    reason = Column(Text, default="", nullable=False)


class Setting(Base):
    __tablename__ = "settings"

    key = Column(String(64), primary_key=True)
    value_json = Column(Text, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
