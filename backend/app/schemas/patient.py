from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.file import MedicalRecordResponse


class PatientProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    full_name: str
    email: EmailStr
    phone: str
    date_of_birth: Optional[date] = None
    gender: Optional[str] = None
    blood_group: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    medical_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class PatientProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=30)
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(default=None, max_length=30)
    blood_group: Optional[str] = Field(default=None, max_length=10)
    address: Optional[str] = Field(default=None, max_length=500)
    emergency_contact: Optional[str] = Field(default=None, max_length=100)
    medical_notes: Optional[str] = None


class DoctorPatientAppointmentItem(BaseModel):
    id: int
    scheduled_at: str
    appointment_date: date
    start_time: str
    end_time: str
    consultation_type: str
    status: str
    reason_for_visit: Optional[str] = None
    clinical_assessment: Optional[str] = None
    consultation_notes: Optional[str] = None


class DoctorPatientPrescriptionItem(BaseModel):
    id: int
    prescription_code: Optional[str] = None
    status: str
    diagnosis: str
    medication_summary: str
    dosage: str
    prescribed_at: datetime


class DoctorPatientClinicalNoteItem(BaseModel):
    id: int
    recorded_at: datetime
    author_name: str
    summary: str


class DoctorPatientRecordResponse(BaseModel):
    id: int
    user_id: int
    patient_code: str
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    date_of_birth: Optional[date] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    blood_group: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    medical_notes: Optional[str] = None
    status: str
    last_visit_at: Optional[datetime] = None
    next_appointment_at: Optional[str] = None
    total_visits: int
    medical_records_count: int
    prescriptions_count: int
    appointment_history: List[DoctorPatientAppointmentItem] = Field(default_factory=list)
    prescriptions: List[DoctorPatientPrescriptionItem] = Field(default_factory=list)
    clinical_notes: List[DoctorPatientClinicalNoteItem] = Field(default_factory=list)
    medical_records: List[MedicalRecordResponse] = Field(default_factory=list)


class PaginatedDoctorPatientsResponse(BaseModel):
    items: List[DoctorPatientRecordResponse]
    total: int
    page: int
    page_size: int
