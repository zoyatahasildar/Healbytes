from datetime import date, datetime, time
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.appointment import AppointmentStatus, ConsultationType


class AppointmentCreateRequest(BaseModel):
    doctor_id: int
    availability_slot_id: int
    consultation_type: ConsultationType
    reason_for_visit: Optional[str] = Field(default=None, max_length=1000)


class AppointmentApproveRequest(BaseModel):
    meeting_link: Optional[str] = Field(default=None, max_length=500)


class AppointmentMeetingLinkRequest(BaseModel):
    meeting_link: str = Field(..., min_length=5, max_length=500)


class AppointmentNotesRequest(BaseModel):
    consultation_notes: Optional[str] = Field(default=None, max_length=5000)
    clinical_assessment: Optional[str] = Field(default=None, max_length=3000)


class AppointmentCompleteRequest(AppointmentNotesRequest):
    pass


class AppointmentRejectRequest(BaseModel):
    rejection_reason: Optional[str] = Field(default=None, max_length=500)


class AppointmentCancelRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)


class AppointmentRescheduleRequest(BaseModel):
    new_slot_id: Optional[int] = None
    reschedule_requested_date: Optional[date] = None
    reschedule_requested_time: Optional[time] = None
    reason: Optional[str] = Field(default=None, max_length=500)


class AppointmentParticipant(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: str


class AppointmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    doctor_id: int
    availability_slot_id: Optional[int] = None
    appointment_date: date
    start_time: time
    end_time: time
    consultation_type: ConsultationType
    status: AppointmentStatus
    reason_for_visit: Optional[str] = None
    meeting_link: Optional[str] = None
    rejection_reason: Optional[str] = None
    reschedule_requested_date: Optional[date] = None
    reschedule_requested_time: Optional[time] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    consultation_notes: Optional[str] = None
    clinical_assessment: Optional[str] = None
    patient: Optional[AppointmentParticipant] = None
    doctor: Optional[AppointmentParticipant] = None
    created_at: datetime
    updated_at: datetime
