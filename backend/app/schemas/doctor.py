from datetime import date, datetime, time
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class DoctorSlotSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: date
    start_time: time
    end_time: time
    slot_duration: int
    status: str


class DoctorProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    full_name: str
    email: EmailStr
    phone: str
    specialization: str
    qualification: str
    experience_years: int
    consultation_fee: Decimal
    profile_image: Optional[str] = None
    bio: Optional[str] = None
    clinic_address: Optional[str] = None
    consultation_modes: List[str]
    verification_status: str
    is_online: bool = True
    available_slots: List[DoctorSlotSummary] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class DoctorProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    specialization: Optional[str] = Field(default=None, min_length=2, max_length=120)
    qualification: Optional[str] = Field(default=None, min_length=2, max_length=255)
    experience_years: Optional[int] = Field(default=None, ge=0, le=80)
    consultation_fee: Optional[Decimal] = Field(default=None, ge=0)
    profile_image: Optional[str] = Field(default=None, max_length=500)
    bio: Optional[str] = None
    clinic_address: Optional[str] = Field(default=None, max_length=500)
    consultation_modes: Optional[List[str]] = None
    is_online: Optional[bool] = None

    @field_validator("consultation_modes")
    @classmethod
    def validate_modes(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        allowed = {"IN_PERSON", "VIRTUAL"}
        cleaned = [m.upper() for m in v if m.upper() in allowed]
        if not cleaned:
            raise ValueError("consultation_modes must include IN_PERSON and/or VIRTUAL.")
        return list(dict.fromkeys(cleaned))


class DoctorOnlineStatusUpdate(BaseModel):
    is_online: bool
