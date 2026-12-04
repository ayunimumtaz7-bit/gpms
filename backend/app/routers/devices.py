from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Device, PumpEvent, User
from app.schemas import ModeUpdate
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["Devices & Events"])


@router.get("/devices")
def list_devices(db: Session = Depends(get_db)):
    devices = db.query(Device).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "online": d.online,
            "last_seen": d.last_seen,
            "rssi": d.rssi,
            "pump_state": d.pump_state,
            "humidifier_state": d.humidifier_state,
            "relay3_state": d.relay3_state,
            "relay4_state": d.relay4_state,
            "is_simulated": d.is_simulated,
            "mode": d.mode,
            "topics": {
                "telemetry": f"greenhouse/{d.id}/telemetry",
                "command": f"greenhouse/{d.id}/command",
                "status": f"greenhouse/{d.id}/status",
            },
        }
        for d in devices
    ]


@router.put("/devices/{device_id}/mode")
def update_device_mode(
    device_id: str,
    body: ModeUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    dev = db.query(Device).filter(Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Perangkat tidak ditemukan.")
    dev.mode = body.mode
    db.commit()
    db.refresh(dev)
    ws_manager.broadcast_threadsafe("device:mode", {"id": dev.id, "mode": dev.mode})
    return dev


@router.get("/pump-events")
def list_pump_events(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return (
        db.query(PumpEvent)
        .order_by(PumpEvent.started_at.desc())
        .limit(limit)
        .all()
    )
