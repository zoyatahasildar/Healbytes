from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.exceptions import ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.medical_record import MedicalRecord, StoredFile
from app.models.message import Message
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.file import StoredFileResponse
from app.services.audit_service import record_audit_log
from app.services.storage_service import storage_service

router = APIRouter(prefix="/files", tags=["File Sharing"])


@router.post(
    "/upload",
    response_model=StoredFileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a PDF or image file securely",
)
async def upload_file(
    file: UploadFile = File(...),
    appointment_id: Optional[int] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StoredFileResponse:
    if appointment_id is not None:
        appt = (
            db.query(Appointment).filter(Appointment.id == appointment_id).first()
        )
        if not appt:
            raise NotFoundException("Referenced appointment not found.")
        if current_user.id not in (appt.patient_id, appt.doctor_id):
            raise ForbiddenException("You are not a participant of this appointment.")

    original_name, stored_name, content_type, size = await storage_service.save_upload(
        file
    )

    stored = StoredFile(
        uploaded_by=current_user.id,
        original_filename=original_name,
        stored_filename=stored_name,
        file_url="",  # populated after ID assignment
        file_type=content_type,
        file_size=size,
        appointment_id=appointment_id,
    )
    db.add(stored)
    db.flush()
    stored.file_url = f"/api/v1/files/{stored.id}"
    db.commit()
    db.refresh(stored)

    return StoredFileResponse.model_validate(stored)


@router.get(
    "/{file_id}",
    summary="Download or view an uploaded file (authorized users only)",
)
def download_file(
    file_id: int,
    inline: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    stored = db.query(StoredFile).filter(StoredFile.id == file_id).first()
    if not stored:
        raise NotFoundException("File not found.")

    authorized = stored.uploaded_by == current_user.id
    if not authorized and stored.appointment_id is not None:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == stored.appointment_id)
            .first()
        )
        if appt and current_user.id in (appt.patient_id, appt.doctor_id):
            authorized = True

    if not authorized:
        # Allow message participants if the file was shared in a chat message
        has_msg = (
            db.query(Message.id)
            .filter(
                Message.attachment_url == stored.file_url,
                (Message.sender_id == current_user.id)
                | (Message.receiver_id == current_user.id),
            )
            .first()
        )
        if has_msg:
            authorized = True

    if not authorized:
        # Also allow if the file is linked to a MedicalRecord belonging to this patient or their caring doctor
        rec = (
            db.query(MedicalRecord)
            .filter(MedicalRecord.file_url == stored.file_url)
            .first()
        )
        if rec:
            if rec.patient_id == current_user.id:
                authorized = True
            else:
                has_rec_care = (
                    db.query(Appointment.id)
                    .filter(
                        Appointment.doctor_id == current_user.id,
                        Appointment.patient_id == rec.patient_id,
                    )
                    .first()
                )
                if has_rec_care:
                    authorized = True

    if not authorized:
        raise ForbiddenException("You are not authorized to download this file.")

    path = storage_service.get_file_path(stored.stored_filename)
    if not path.exists():
        raise NotFoundException("File content is missing from storage.")

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="FILE_DOWNLOADED",
        entity_type="stored_file",
        entity_id=stored.id,
    )
    db.commit()

    return FileResponse(
        path=path,
        media_type=stored.file_type,
        filename=stored.original_filename,
        content_disposition_type="inline" if inline else "attachment",
    )


@router.delete(
    "/{file_id}",
    response_model=MessageResponse,
    summary="Delete an uploaded file (uploader only)",
)
def delete_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    stored = db.query(StoredFile).filter(StoredFile.id == file_id).first()
    if not stored:
        raise NotFoundException("File not found.")
    if stored.uploaded_by != current_user.id:
        raise ForbiddenException("Only the file owner can delete this file.")

    storage_service.delete_file(stored.stored_filename)
    db.delete(stored)
    db.commit()
    return MessageResponse(success=True, message="File deleted successfully.")
