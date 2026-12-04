from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import CalibratePumpRequest, RelaysUpdate, ReservoirUpdate
from app.services.control_service import send_control_command
from app.services.seed_service import get_setting_dict, set_setting_dict
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/settings", tags=["Settings"])


def _all_settings(db: Session) -> dict:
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
    return {"reservoir": reservoir, "relays": relays}


@router.get("")
def get_settings(db: Session = Depends(get_db)):
    return _all_settings(db)


@router.put("")
def update_settings(
    body: ReservoirUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    current = _all_settings(db)["reservoir"]
    updated = {
        "capacity_liters": body.capacity_liters,
        "remaining_liters": min(
            body.capacity_liters,
            body.remaining_liters if body.remaining_liters is not None else current.get("remaining_liters", 15.0),
        ),
        "flow_rate_ml_per_sec": body.flow_rate_ml_per_sec,
        "humidifier_auto_enabled": (
            body.humidifier_auto_enabled
            if body.humidifier_auto_enabled is not None
            else current.get("humidifier_auto_enabled", True)
        ),
    }
    set_setting_dict(db, "reservoir", updated)
    ws_manager.broadcast_threadsafe("settings:update", {"reservoir": updated})
    return updated


@router.post("/refill")
def refill_reservoir(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    current = _all_settings(db)["reservoir"]
    current["remaining_liters"] = current.get("capacity_liters", 20.0)
    set_setting_dict(db, "reservoir", current)
    ws_manager.broadcast_threadsafe("settings:update", {"reservoir": current})
    return current


@router.post("/calibrate-pump")
def calibrate_pump(
    body: CalibratePumpRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Hitung debit pompa (mL/detik) dari pengukuran gelas ukur (default 10 detik)."""
    flow_ml_per_sec = round(body.ml / body.duration_sec, 2)
    current = _all_settings(db)["reservoir"]
    current["flow_rate_ml_per_sec"] = flow_ml_per_sec
    set_setting_dict(db, "reservoir", current)
    ws_manager.broadcast_threadsafe("settings:update", {"reservoir": current})
    return {
        "flow_rate_ml_per_sec": flow_ml_per_sec,
        "measured_ml": body.ml,
        "duration_sec": body.duration_sec,
        "calibrated_by": user.username,
    }


@router.put("/relays")
def update_relays(
    body: RelaysUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    current = _all_settings(db)["relays"]
    current["relay3"] = body.relay3.model_dump()
    current["relay4"] = body.relay4.model_dump()
    set_setting_dict(db, "relays", current)
    ws_manager.broadcast_threadsafe("settings:update", {"relays": current})
    return current
