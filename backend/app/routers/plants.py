from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Plant, User
from app.schemas import PlantCreate, PlantUpdate
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/plants", tags=["Plants"])


def _serialize_plants(db: Session) -> list[dict]:
    plants = db.query(Plant).order_by(Plant.id.asc()).all()
    return [
        {
            "id": p.id,
            "name": p.name,
            "latin_name": p.latin_name,
            "growth_stage": p.growth_stage,
            "device_id": p.device_id,
        }
        for p in plants
    ]


@router.get("")
def list_plants(db: Session = Depends(get_db)):
    return _serialize_plants(db)


@router.post("", status_code=201)
def create_plant(
    body: PlantCreate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    plant = Plant(
        name=body.name,
        latin_name=body.latin_name,
        growth_stage=body.growth_stage,
        device_id=body.device_id,
    )
    db.add(plant)
    db.commit()
    db.refresh(plant)
    ws_manager.broadcast_threadsafe("plants:update", _serialize_plants(db))
    return plant


@router.put("/{plant_id}")
def update_plant(
    plant_id: int,
    body: PlantUpdate,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    plant = db.query(Plant).filter(Plant.id == plant_id).first()
    if not plant:
        raise HTTPException(status_code=404, detail="Tanaman tidak ditemukan.")
    if body.name is not None:
        plant.name = body.name
    if body.latin_name is not None:
        plant.latin_name = body.latin_name
    if body.growth_stage is not None:
        plant.growth_stage = body.growth_stage
    db.commit()
    db.refresh(plant)
    ws_manager.broadcast_threadsafe("plants:update", _serialize_plants(db))
    return plant


@router.delete("/{plant_id}")
def delete_plant(
    plant_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    plant = db.query(Plant).filter(Plant.id == plant_id).first()
    if not plant:
        raise HTTPException(status_code=404, detail="Tanaman tidak ditemukan.")
    db.delete(plant)
    db.commit()
    ws_manager.broadcast_threadsafe("plants:update", _serialize_plants(db))
    return {"ok": True}
