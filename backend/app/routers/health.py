import time
from fastapi import APIRouter
from app.config import settings
from app.database import check_db_connection
from app.mqtt_client import is_mqtt_connected

router = APIRouter(prefix="/api/health", tags=["Health"])
_START_TIME = time.monotonic()


@router.get("")
def health():
    return {
        "ok": True,
        "service": "gpms-fastapi",
        "db_mode": settings.db_mode,
        "db_connected": check_db_connection(),
        "mqtt_connected": is_mqtt_connected(),
        "simulator": settings.simulator,
        "demo_mode": settings.demo_mode,
        "uptime_sec": round(time.monotonic() - _START_TIME),
    }
