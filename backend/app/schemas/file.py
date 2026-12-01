from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class StoredFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    uploaded_by: int
    original_filename: str
    file_url: str
    file_type: str
    file_size: int
    appointment_id: Optional[int] = None
    created_at: datetime


class MedicalRecordCreateRequest(BaseModel):
    patient_id: Optional[int] = None
    appointment_id: Optional[int] = None
    title: str = Field(..., min_length=2, max_length=255)
    category: str = Field(default="other", max_length=60)
    source_facility: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=2000)
    file_url: str = Field(..., min_length=1, max_length=500)
    file_type: str = Field(..., min_length=1, max_length=100)
    file_size: int = Field(..., ge=1)


class MedicalRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    uploaded_by: int
    appointment_id: Optional[int] = None
    title: str
    category: str = "other"
    source_facility: Optional[str] = None
    description: Optional[str] = None
    file_url: str
    file_type: str
    file_size: int
    created_at: datetime
