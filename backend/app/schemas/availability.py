from datetime import date as dt_date, datetime, time
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.availability import SlotStatus

DayOfWeek = Literal[
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
]


class AvailabilitySlotCreate(BaseModel):
    date: dt_date
    start_time: time
    end_time: time
    slot_duration: int = Field(default=30, ge=10, le=240)

    @model_validator(mode="after")
    def validate_times(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time.")
        return self


class AvailabilitySlotUpdate(BaseModel):
    date: Optional[dt_date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    slot_duration: Optional[int] = Field(default=None, ge=10, le=240)
    status: Optional[SlotStatus] = None


class AvailabilitySlotResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    date: dt_date
    start_time: time
    end_time: time
    slot_duration: int
    status: SlotStatus
    created_at: datetime


class TimeIntervalSchema(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    start_time: str = Field(..., pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: str = Field(..., pattern=r"^([01]\d|2[0-3]):[0-5]\d$")

    @model_validator(mode="after")
    def validate_interval(self):
        if self.end_time <= self.start_time:
            raise ValueError("Interval end_time must be after start_time.")
        return self


class DayAvailabilitySchema(BaseModel):
    day: DayOfWeek
    enabled: bool = False
    working_intervals: List[TimeIntervalSchema] = Field(default_factory=list)
    breaks: List[TimeIntervalSchema] = Field(default_factory=list)


class DateOverrideSchema(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    date: dt_date
    reason: Optional[str] = Field(default=None, max_length=255)
    working_intervals: List[TimeIntervalSchema] = Field(default_factory=list)
    breaks: List[TimeIntervalSchema] = Field(default_factory=list)


class UnavailableDateSchema(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    date: dt_date
    reason: Optional[str] = Field(default=None, max_length=255)


class DoctorAvailabilityConfigUpdate(BaseModel):
    timezone: str = Field(default="UTC", min_length=1, max_length=80)
    slot_duration_minutes: int = Field(default=30, ge=10, le=240)
    weekly_schedule: List[DayAvailabilitySchema] = Field(..., min_length=7, max_length=7)
    date_overrides: List[DateOverrideSchema] = Field(default_factory=list)
    unavailable_dates: List[UnavailableDateSchema] = Field(default_factory=list)


class DoctorAvailabilityConfigResponse(BaseModel):
    doctor_id: int
    timezone: str
    slot_duration_minutes: int
    weekly_schedule: List[DayAvailabilitySchema]
    date_overrides: List[DateOverrideSchema]
    unavailable_dates: List[UnavailableDateSchema]
    updated_at: datetime


class GenerateSlotsRequest(BaseModel):
    start_date: Optional[dt_date] = None
    days: int = Field(default=14, ge=1, le=60)


class GenerateSlotsResponse(BaseModel):
    created_count: int
    skipped_count: int
    slots: List[AvailabilitySlotResponse]
