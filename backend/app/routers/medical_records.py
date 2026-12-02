from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_doctor, require_patient
from app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.medical_record import MedicalRecord
from app.models.user import User, UserRole
from app.schemas.file import MedicalRecordCreateRequest, MedicalRecordResponse
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification

router = APIRouter(prefix="/medical-records", tags=["Medical Records"])


@router.post(
    "",
    response_model=MedicalRecordResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a medical record entry (patient or authorized doctor)",
)
def create_medical_record(
    payload: MedicalRecordCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicalRecordResponse:
    if current_user.role == UserRole.PATIENT:
        target_patient_id = current_user.id
    else:
        if payload.patient_id is None:
            raise BadRequestException("patient_id is required when a doctor uploads a record.")
        has_care = (
            db.query(Appointment.id)
            .filter(
                Appointment.doctor_id == current_user.id,
                Appointment.patient_id == payload.patient_id,
            )
            .first()
        )
        if not has_care:
            raise ForbiddenException(
                "You can only upload medical records for patients you have an appointment with."
            )
        target_patient_id = payload.patient_id

    if payload.appointment_id is not None:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == payload.appointment_id)
            .first()
        )
        if not appt or appt.patient_id != target_patient_id:
            raise BadRequestException("Invalid appointment_id for this patient.")

    record = MedicalRecord(
        patient_id=target_patient_id,
        uploaded_by=current_user.id,
        appointment_id=payload.appointment_id,
        title=payload.title.strip(),
        category=(payload.category or "other").strip().lower(),
        source_facility=payload.source_facility.strip() if payload.source_facility else None,
        description=payload.description,
        file_url=payload.file_url,
        file_type=payload.file_type,
        file_size=payload.file_size,
    )
    db.add(record)
    db.flush()

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="MEDICAL_RECORD_CREATED",
        entity_type="medical_record",
        entity_id=record.id,
        details={"patient_id": target_patient_id, "category": record.category},
    )

    if current_user.role == UserRole.DOCTOR:
        create_notification(
            db=db,
            user_id=target_patient_id,
            title="New Medical Record Added",
            message=f"Dr. {current_user.full_name} added medical record: {record.title}.",
            notification_type="MEDICAL_RECORD_ADDED",
            related_entity_id=record.id,
            related_entity_type="medical_record",
        )
    elif current_user.role == UserRole.PATIENT:
        if payload.appointment_id is not None:
            appt_doc_ids = [
                row[0]
                for row in db.query(Appointment.doctor_id)
                .filter(Appointment.id == payload.appointment_id)
                .distinct()
                .all()
            ]
        else:
            appt_doc_ids = [
                row[0]
                for row in db.query(Appointment.doctor_id)
                .filter(Appointment.patient_id == current_user.id)
                .distinct()
                .all()
            ]
        for doc_id in appt_doc_ids:
            create_notification(
                db=db,
                user_id=doc_id,
                title="Medical Record Uploaded",
                message=f"{current_user.full_name} uploaded a new medical document: {record.title}.",
                notification_type="MEDICAL_RECORD_ADDED",
                related_entity_id=record.id,
                related_entity_type="medical_record",
            )

    db.commit()
    db.refresh(record)
    return MedicalRecordResponse.model_validate(record)


@router.get(
    "/my",
    response_model=List[MedicalRecordResponse],
    summary="List authenticated patient's medical records",
)
def get_my_records(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[MedicalRecordResponse]:
    records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == current_user.id)
        .order_by(MedicalRecord.created_at.desc())
        .all()
    )
    return [MedicalRecordResponse.model_validate(r) for r in records]


@router.get(
    "/patient/{patient_id}",
    response_model=List[MedicalRecordResponse],
    summary="List medical records for a patient under the authenticated doctor's care",
)
def get_patient_records_for_doctor(
    patient_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[MedicalRecordResponse]:
    has_care = (
        db.query(Appointment.id)
        .filter(
            Appointment.doctor_id == current_user.id,
            Appointment.patient_id == patient_id,
        )
        .first()
    )
    if not has_care:
        raise ForbiddenException("You are not authorized to view records for this patient.")

    records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == patient_id)
        .order_by(MedicalRecord.created_at.desc())
        .all()
    )
    return [MedicalRecordResponse.model_validate(r) for r in records]


@router.get(
    "/{record_id}",
    response_model=MedicalRecordResponse,
    summary="Get a medical record by ID (patient owner or authorized doctor)",
)
def get_medical_record(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicalRecordResponse:
    record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
    if not record:
        raise NotFoundException("Medical record not found.")

    if current_user.role == UserRole.PATIENT:
        if record.patient_id != current_user.id:
            raise ForbiddenException("You cannot access another patient's medical record.")
    elif current_user.role == UserRole.DOCTOR:
        has_care = (
            db.query(Appointment.id)
            .filter(
                Appointment.doctor_id == current_user.id,
                Appointment.patient_id == record.patient_id,
            )
            .first()
        )
        if not has_care and record.uploaded_by != current_user.id:
            raise ForbiddenException("You are not authorized to view this medical record.")

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="MEDICAL_RECORD_VIEWED",
        entity_type="medical_record",
        entity_id=record.id,
    )
    db.commit()
    return MedicalRecordResponse.model_validate(record)
