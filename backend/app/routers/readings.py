from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Reading
from app.schemas import ReadingOut

router = APIRouter(prefix="/api/readings", tags=["Readings"])


def _parse_range_hours(range_str: str) -> int:
    mapping = {"1h": 1, "6h": 6, "24h": 24, "7d": 24 * 7}
    return mapping.get(range_str, 24)


@router.get("", response_model=list[ReadingOut])
def get_readings(
    device_id: str = Query(default=settings.device_id),
    range: str = Query(default="24h"),
    from_ts: Optional[datetime] = Query(default=None, alias="from"),
    to_ts: Optional[datetime] = Query(default=None, alias="to"),
    limit: int = Query(default=1000, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    q = db.query(Reading).filter(Reading.device_id == device_id)
    if from_ts:
        q = q.filter(Reading.timestamp >= from_ts)
    else:
        since = datetime.now(timezone.utc) - timedelta(hours=_parse_range_hours(range))
        q = q.filter(Reading.timestamp >= since)

    if to_ts:
        q = q.filter(Reading.timestamp <= to_ts)

    rows = q.order_by(Reading.timestamp.desc()).limit(limit).all()
    return list(reversed(rows))


@router.get("/latest", response_model=Optional[ReadingOut])
def get_latest_reading(
    device_id: str = Query(default=settings.device_id),
    db: Session = Depends(get_db),
):
    return (
        db.query(Reading)
        .filter(Reading.device_id == device_id)
        .order_by(Reading.timestamp.desc())
        .first()
    )


@router.get("/export.csv")
def export_csv(
    device_id: str = Query(default=settings.device_id),
    range: str = Query(default="24h"),
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(hours=_parse_range_hours(range))
    rows = (
        db.query(Reading)
        .filter(Reading.device_id == device_id, Reading.timestamp >= since)
        .order_by(Reading.timestamp.asc())
        .limit(5000)
        .all()
    )
    lines = [
        "timestamp,device_id,temperature_c,humidity_pct,soil_moisture_pct,soil_raw,pump_state,humidifier_state,rssi,is_simulated"
    ]
    for r in rows:
        lines.append(
            f"{r.timestamp.isoformat()},{r.device_id},{r.temperature},{r.humidity},"
            f"{r.soil_moisture},{r.soil_raw or ''},{r.pump_state},{r.humidifier_state},"
            f"{r.rssi or ''},{r.is_simulated}"
        )
    csv_text = "\n".join(lines)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="gpms-readings-{range}.csv"'},
    )
