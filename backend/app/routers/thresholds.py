from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.models import Threshold, User
from app.schemas import ThresholdUpdate
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/thresholds", tags=["Thresholds"])


@router.get("")
def get_thresholds(
    device_id: str = Query(default=settings.device_id),
    db: Session = Depends(get_db),
):
    t = db.query(Threshold).filter(Threshold.device_id == device_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Threshold perangkat tidak ditemukan.")
    return t


@router.put("")
def update_thresholds(
    body: ThresholdUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    if body.soil_min >= body.soil_max:
        raise HTTPException(status_code=400, detail="soil_min harus lebih kecil dari soil_max.")
    if body.temp_min >= body.temp_max:
        raise HTTPException(status_code=400, detail="temp_min harus lebih kecil dari temp_max.")

    t = db.query(Threshold).filter(Threshold.device_id == body.device_id).first()
    if not t:
        t = Threshold(device_id=body.device_id)
        db.add(t)

    t.soil_min = body.soil_min
    t.soil_max = body.soil_max
    t.temp_min = body.temp_min
    t.temp_max = body.temp_max
    t.hum_min = body.hum_min
    t.max_pump_duration = body.max_pump_duration
    db.commit()
    db.refresh(t)
    ws_manager.broadcast_threadsafe("thresholds:update", {
        "device_id": t.device_id,
        "soil_min": t.soil_min,
        "soil_max": t.soil_max,
        "temp_min": t.temp_min,
        "temp_max": t.temp_max,
        "hum_min": t.hum_min,
        "max_pump_duration": t.max_pump_duration,
    })
    return t
