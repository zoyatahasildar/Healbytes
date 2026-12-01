from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class MedicineItem(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    dosage: str = Field(..., min_length=1, max_length=100)
    frequency: str = Field(..., min_length=1, max_length=100)
    duration: str = Field(..., min_length=1, max_length=100)
    instructions: Optional[str] = Field(default=None, max_length=300)


class PrescriptionCreateRequest(BaseModel):
    patient_id: int
    appointment_id: Optional[int] = None
    diagnosis: str = Field(..., min_length=2, max_length=2000)
    medicines: List[MedicineItem] = Field(..., min_length=1)
    dosage_instructions: Optional[str] = Field(default=None, max_length=2000)
    duration: Optional[str] = Field(default=None, max_length=120)
    additional_notes: Optional[str] = Field(default=None, max_length=2000)


class PrescriptionDoctorInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    specialization: Optional[str] = None
    qualification: Optional[str] = None


class PrescriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    patient_id: int
    appointment_id: Optional[int] = None
    diagnosis: str
    medicines: List[MedicineItem]
    dosage_instructions: Optional[str] = None
    duration: Optional[str] = None
    additional_notes: Optional[str] = None
    doctor: Optional[PrescriptionDoctorInfo] = None
    created_at: datetime
    updated_at: datetime
