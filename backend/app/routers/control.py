from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.schemas import ControlRequest, ControlResponse
from app.services.control_service import send_control_command

router = APIRouter(prefix="/api", tags=["Control"])


@router.post("/pump", response_model=ControlResponse)
def control_pump(
    body: ControlRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return send_control_command(
        db=db,
        device_id=body.device_id,
        channel="pump",
        state=body.state,
        duration=body.duration,
        source="manual",
        reason=f"Kontrol manual pompa oleh {user.username}",
    )


@router.post("/humidifier", response_model=ControlResponse)
def control_humidifier(
    body: ControlRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return send_control_command(
        db=db,
        device_id=body.device_id,
        channel="humidifier",
        state=body.state,
        duration=body.duration,
        source="manual",
        reason=f"Kontrol manual humidifier oleh {user.username}",
    )


@router.post("/relay/{channel}", response_model=ControlResponse)
def control_relay(
    channel: str,
    body: ControlRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if channel not in ("relay3", "relay4"):
        raise HTTPException(status_code=400, detail="Channel harus relay3 atau relay4.")
    return send_control_command(
        db=db,
        device_id=body.device_id,
        channel=channel,
        state=body.state,
        duration=body.duration,
        source="manual",
        reason=f"Kontrol manual {channel} oleh {user.username}",
    )
