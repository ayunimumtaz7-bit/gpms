from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Alert, User
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("")
def list_alerts(
    active_only: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(Alert)
    if active_only:
        q = q.filter(Alert.acknowledged == False)  # noqa: E712
    return q.order_by(Alert.created_at.desc()).limit(limit).all()


@router.put("/{alert_id}/ack")
def acknowledge_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert tidak ditemukan.")
    alert.acknowledged = True
    db.commit()
    db.refresh(alert)
    ws_manager.broadcast_threadsafe("alert:ack", {"id": alert.id})
    return alert
