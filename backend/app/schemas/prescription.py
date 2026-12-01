from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.prescription import PrescriptionStatus


class MedicineItem(BaseModel):
    id: Optional[str] = Field(default=None, max_length=80)
    name: str = Field(..., min_length=1, max_length=200)
    strength: Optional[str] = Field(default=None, max_length=100)
    dosage: str = Field(..., min_length=1, max_length=100)
    route: Optional[str] = Field(default="oral", max_length=40)
    frequency: str = Field(..., min_length=1, max_length=100)
    duration: str = Field(..., min_length=1, max_length=100)
    quantity: Optional[str] = Field(default=None, max_length=80)
    food_timing: Optional[str] = Field(default="after_food", max_length=40)
    instructions: Optional[str] = Field(default=None, max_length=300)


class PrescriptionAuditEntrySchema(BaseModel):
    id: str
    action: str
    timestamp: str
    actor_name: str
    note: Optional[str] = None


class PrescriptionCreateRequest(BaseModel):
    patient_id: int
    appointment_id: Optional[int] = None
    status: PrescriptionStatus = PrescriptionStatus.ISSUED
    diagnosis: str = Field(..., min_length=2, max_length=2000)
    clinical_notes: Optional[str] = Field(default=None, max_length=3000)
    investigation_refs: List[str] = Field(default_factory=list)
    general_instructions: Optional[str] = Field(default=None, max_length=2000)
    medicines: List[MedicineItem] = Field(..., min_length=1)
    dosage_instructions: Optional[str] = Field(default=None, max_length=2000)
    duration: Optional[str] = Field(default=None, max_length=120)
    additional_notes: Optional[str] = Field(default=None, max_length=2000)


class PrescriptionUpdateRequest(BaseModel):
    diagnosis: Optional[str] = Field(default=None, min_length=2, max_length=2000)
    clinical_notes: Optional[str] = Field(default=None, max_length=3000)
    investigation_refs: Optional[List[str]] = None
    general_instructions: Optional[str] = Field(default=None, max_length=2000)
    medicines: Optional[List[MedicineItem]] = Field(default=None, min_length=1)
    dosage_instructions: Optional[str] = Field(default=None, max_length=2000)
    duration: Optional[str] = Field(default=None, max_length=120)
    additional_notes: Optional[str] = Field(default=None, max_length=2000)


class PrescriptionCancelRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)


class PrescriptionAmendRequest(BaseModel):
    status: PrescriptionStatus = PrescriptionStatus.ISSUED
    diagnosis: Optional[str] = Field(default=None, min_length=2, max_length=2000)
    clinical_notes: Optional[str] = Field(default=None, max_length=3000)
    investigation_refs: Optional[List[str]] = None
    general_instructions: Optional[str] = Field(default=None, max_length=2000)
    medicines: Optional[List[MedicineItem]] = Field(default=None, min_length=1)
    dosage_instructions: Optional[str] = Field(default=None, max_length=2000)
    duration: Optional[str] = Field(default=None, max_length=120)
    additional_notes: Optional[str] = Field(default=None, max_length=2000)
    amendment_note: Optional[str] = Field(default=None, max_length=500)


class PrescriptionDoctorInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    specialization: Optional[str] = None
    qualification: Optional[str] = None


class PrescriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    prescription_code: Optional[str] = None
    status: str = PrescriptionStatus.ISSUED.value
    doctor_id: int
    patient_id: int
    patient_name: Optional[str] = None
    appointment_id: Optional[int] = None
    diagnosis: str
    clinical_notes: Optional[str] = None
    investigation_refs: List[str] = Field(default_factory=list)
    general_instructions: Optional[str] = None
    medicines: List[MedicineItem]
    dosage_instructions: Optional[str] = None
    duration: Optional[str] = None
    additional_notes: Optional[str] = None
    issued_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    cancellation_reason: Optional[str] = None
    supersedes_prescription_id: Optional[int] = None
    audit_log: List[PrescriptionAuditEntrySchema] = Field(default_factory=list)
    doctor: Optional[PrescriptionDoctorInfo] = None
    created_at: datetime
    updated_at: datetime
