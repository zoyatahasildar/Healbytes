from datetime import date, datetime, time
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.availability import SlotStatus


class AvailabilitySlotCreate(BaseModel):
    date: date
    start_time: time
    end_time: time
    slot_duration: int = Field(default=30, ge=10, le=240)

    @model_validator(mode="after")
    def validate_times(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time.")
        return self


class AvailabilitySlotUpdate(BaseModel):
    date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    slot_duration: Optional[int] = Field(default=None, ge=10, le=240)
    status: Optional[SlotStatus] = None


class AvailabilitySlotResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    date: date
    start_time: time
    end_time: time
    slot_duration: int
    status: SlotStatus
    created_at: datetime
