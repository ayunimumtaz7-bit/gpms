from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class UserOut(BaseModel):
    id: int
    username: str
    role: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ControlRequest(BaseModel):
    device_id: str = "esp32-01"
    state: Literal["on", "off", "ON", "OFF"]
    duration: Optional[int] = None


class ControlResponse(BaseModel):
    cmd_id: str
    device_id: str
    channel: str
    state: str
    duration: Optional[int] = None
    status: str  # "pending" | "confirmed"


class ThresholdUpdate(BaseModel):
    device_id: str = "esp32-01"
    soil_min: float = Field(ge=0, le=100)
    soil_max: float = Field(ge=0, le=100)
    temp_min: float = Field(ge=0, le=50)
    temp_max: float = Field(ge=0, le=60)
    hum_min: float = Field(ge=0, le=100)
    max_pump_duration: int = Field(ge=1, le=20)
    cooldown_minutes: int = Field(ge=1, le=1440)


class PlantCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    latin_name: str = "Brassica rapa subsp. chinensis"
    growth_stage: str = "Vegetative"
    device_id: str = "esp32-01"


class PlantUpdate(BaseModel):
    name: Optional[str] = None
    latin_name: Optional[str] = None
    growth_stage: Optional[str] = None


class ModeUpdate(BaseModel):
    mode: Literal["auto", "manual"]


class ReservoirUpdate(BaseModel):
    capacity_liters: float = Field(ge=1, le=1000)
    remaining_liters: Optional[float] = Field(default=None, ge=0, le=1000)
    flow_rate_ml_per_sec: float = Field(ge=1, le=2000)
    humidifier_auto_enabled: Optional[bool] = None


class CalibratePumpRequest(BaseModel):
    ml: float = Field(gt=0, le=5000)
    duration_sec: int = Field(default=10, ge=1, le=20)


class RelayChannelConfig(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    function: str = Field(min_length=1, max_length=100)
    enabled: bool = True


class RelaysUpdate(BaseModel):
    relay3: RelayChannelConfig
    relay4: RelayChannelConfig


class ReadingOut(BaseModel):
    id: int
    device_id: str
    temperature: float
    humidity: float
    soil_moisture: float
    soil_raw: Optional[int] = None
    pump_state: bool
    humidifier_state: bool
    rssi: Optional[int] = None
    is_simulated: bool
    timestamp: datetime

    model_config = {"from_attributes": True}
