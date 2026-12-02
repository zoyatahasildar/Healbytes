from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Body, Depends, Query, Response, status
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_doctor, require_patient
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.prescription import Prescription, PrescriptionStatus
from app.models.user import User, UserRole
from app.schemas.prescription import (
    PrescriptionAmendRequest,
    PrescriptionCancelRequest,
    PrescriptionCreateRequest,
    PrescriptionDoctorInfo,
    PrescriptionResponse,
    PrescriptionUpdateRequest,
)
from app.services.audit_service import record_audit_log
from app.services.email_service import email_service
from app.services.notification_service import create_notification
from app.utils.pdf_generator import generate_prescription_pdf

router = APIRouter(tags=["Prescriptions"])


def _append_rx_audit(
    existing: Optional[List[Dict[str, Any]]],
    *,
    action: str,
    actor_name: str,
    note: Optional[str] = None,
) -> List[Dict[str, Any]]:
    log = list(existing or [])
    log.append(
        {
            "id": f"aud_{uuid.uuid4().hex[:10]}",
            "action": action,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "actor_name": f"Dr. {actor_name}",
            "note": note,
        }
    )
    return log


def _serialize_prescription(p: Prescription) -> PrescriptionResponse:
    res = PrescriptionResponse.model_validate(p)
    res.patient_name = p.patient.full_name if p.patient else None
    if p.doctor:
        doc_prof = p.doctor.doctor_profile
        res.doctor = PrescriptionDoctorInfo(
            id=p.doctor.id,
            full_name=p.doctor.full_name,
            specialization=doc_prof.specialization if doc_prof else None,
            qualification=doc_prof.qualification if doc_prof else None,
        )
    return res


def _verify_patient_and_appointment(
    db: Session,
    *,
    doctor: User,
    patient_id: int,
    appointment_id: Optional[int],
) -> User:
    patient = (
        db.query(User)
        .filter(
            User.id == patient_id,
            User.role == UserRole.PATIENT,
            User.is_active.is_(True),
        )
        .first()
    )
    if not patient:
        raise NotFoundException("Patient not found.")

    if appointment_id is not None:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == appointment_id)
            .first()
        )
        if not appt:
            raise NotFoundException("Appointment not found.")
        if appt.doctor_id != doctor.id or appt.patient_id != patient.id:
            raise ForbiddenException(
                "Appointment does not match this doctor and patient."
            )
    else:
        has_care = (
            db.query(Appointment.id)
            .filter(
                Appointment.doctor_id == doctor.id,
                Appointment.patient_id == patient.id,
            )
            .first()
        )
        if not has_care:
            raise BadRequestException(
                "Doctor must have an appointment relationship with the patient to create a prescription."
            )
    return patient


@router.post(
    "/prescriptions",
    response_model=PrescriptionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Doctor creates a prescription (draft or issued)",
)
def create_prescription(
    payload: PrescriptionCreateRequest,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    if payload.status not in (PrescriptionStatus.DRAFT, PrescriptionStatus.ISSUED):
        raise BadRequestException("New prescriptions can only start as DRAFT or ISSUED.")

    patient = _verify_patient_and_appointment(
        db,
        doctor=current_user,
        patient_id=payload.patient_id,
        appointment_id=payload.appointment_id,
    )

    now = datetime.now(timezone.utc)
    is_issued = payload.status == PrescriptionStatus.ISSUED
    action_name = "issued" if is_issued else "created_draft"

    prescription = Prescription(
        doctor_id=current_user.id,
        patient_id=patient.id,
        appointment_id=payload.appointment_id,
        status=payload.status.value,
        diagnosis=payload.diagnosis.strip(),
        clinical_notes=payload.clinical_notes,
        investigation_refs=payload.investigation_refs,
        general_instructions=payload.general_instructions,
        medicines=[m.model_dump() for m in payload.medicines],
        dosage_instructions=payload.dosage_instructions or payload.general_instructions,
        duration=payload.duration,
        additional_notes=payload.additional_notes or payload.clinical_notes,
        issued_at=now if is_issued else None,
        audit_log=_append_rx_audit(
            [], action=action_name, actor_name=current_user.full_name
        ),
    )
    db.add(prescription)
    db.flush()
    prescription.prescription_code = f"RX-{prescription.id:06d}"

    record_audit_log(
        db,
        actor_id=current_user.id,
        action=f"PRESCRIPTION_{action_name.upper()}",
        entity_type="prescription",
        entity_id=prescription.id,
        details={"patient_id": patient.id, "status": prescription.status},
    )

    if is_issued:
        create_notification(
            db=db,
            user_id=patient.id,
            title="New Prescription Issued",
            message=f"Dr. {current_user.full_name} issued a new prescription ({prescription.prescription_code}).",
            notification_type="PRESCRIPTION_ISSUED",
            related_entity_id=prescription.id,
            related_entity_type="prescription",
        )

    db.commit()
    db.refresh(prescription)

    if is_issued:
        email_service.send_prescription_issued(
            to_email=patient.email,
            patient_name=patient.full_name,
            doctor_name=current_user.full_name,
            prescription_id=prescription.id,
        )

    return _serialize_prescription(prescription)


@router.put(
    "/prescriptions/{prescription_id}",
    response_model=PrescriptionResponse,
    summary="Update a draft prescription (issued/cancelled prescriptions are immutable)",
)
def update_draft_prescription(
    prescription_id: int,
    payload: PrescriptionUpdateRequest,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    prescription = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not prescription:
        raise NotFoundException("Prescription not found.")
    if prescription.doctor_id != current_user.id:
        raise ForbiddenException("You can only modify your own prescriptions.")
    if prescription.status != PrescriptionStatus.DRAFT.value:
        raise ConflictException(
            "Issued or cancelled prescriptions are immutable; create an amendment instead."
        )

    if payload.diagnosis is not None:
        prescription.diagnosis = payload.diagnosis.strip()
    if payload.clinical_notes is not None:
        prescription.clinical_notes = payload.clinical_notes
        prescription.additional_notes = payload.clinical_notes
    if payload.investigation_refs is not None:
        prescription.investigation_refs = payload.investigation_refs
    if payload.general_instructions is not None:
        prescription.general_instructions = payload.general_instructions
        prescription.dosage_instructions = payload.general_instructions
    if payload.medicines is not None:
        prescription.medicines = [m.model_dump() for m in payload.medicines]
    if payload.dosage_instructions is not None:
        prescription.dosage_instructions = payload.dosage_instructions
    if payload.duration is not None:
        prescription.duration = payload.duration
    if payload.additional_notes is not None:
        prescription.additional_notes = payload.additional_notes

    prescription.audit_log = _append_rx_audit(
        prescription.audit_log,
        action="updated_draft",
        actor_name=current_user.full_name,
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="PRESCRIPTION_DRAFT_UPDATED",
        entity_type="prescription",
        entity_id=prescription.id,
    )
    db.commit()
    db.refresh(prescription)
    return _serialize_prescription(prescription)


@router.post(
    "/prescriptions/{prescription_id}/issue",
    response_model=PrescriptionResponse,
    summary="Issue a draft prescription to the patient",
)
def issue_prescription(
    prescription_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    prescription = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not prescription:
        raise NotFoundException("Prescription not found.")
    if prescription.doctor_id != current_user.id:
        raise ForbiddenException("You can only issue your own prescriptions.")
    if prescription.status != PrescriptionStatus.DRAFT.value:
        raise ConflictException("Only DRAFT prescriptions can be issued.")

    prescription.status = PrescriptionStatus.ISSUED.value
    prescription.issued_at = datetime.now(timezone.utc)
    if not prescription.prescription_code:
        prescription.prescription_code = f"RX-{prescription.id:06d}"
    prescription.audit_log = _append_rx_audit(
        prescription.audit_log,
        action="issued",
        actor_name=current_user.full_name,
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="PRESCRIPTION_ISSUED",
        entity_type="prescription",
        entity_id=prescription.id,
    )

    if prescription.patient:
        create_notification(
            db=db,
            user_id=prescription.patient.id,
            title="New Prescription Issued",
            message=f"Dr. {current_user.full_name} issued a prescription ({prescription.prescription_code}).",
            notification_type="PRESCRIPTION_ISSUED",
            related_entity_id=prescription.id,
            related_entity_type="prescription",
        )

    db.commit()
    db.refresh(prescription)

    if prescription.patient:
        email_service.send_prescription_issued(
            to_email=prescription.patient.email,
            patient_name=prescription.patient.full_name,
            doctor_name=current_user.full_name,
            prescription_id=prescription.id,
        )

    return _serialize_prescription(prescription)


@router.post(
    "/prescriptions/{prescription_id}/cancel",
    response_model=PrescriptionResponse,
    summary="Cancel a draft or issued prescription",
)
def cancel_prescription(
    prescription_id: int,
    payload: Optional[PrescriptionCancelRequest] = Body(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    prescription = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not prescription:
        raise NotFoundException("Prescription not found.")
    if prescription.doctor_id != current_user.id:
        raise ForbiddenException("You can only cancel your own prescriptions.")
    if prescription.status == PrescriptionStatus.CANCELLED.value:
        raise ConflictException("Prescription is already cancelled.")

    reason = payload.reason.strip() if payload and payload.reason else None
    prescription.status = PrescriptionStatus.CANCELLED.value
    prescription.cancelled_at = datetime.now(timezone.utc)
    prescription.cancellation_reason = reason
    prescription.audit_log = _append_rx_audit(
        prescription.audit_log,
        action="cancelled",
        actor_name=current_user.full_name,
        note=reason,
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="PRESCRIPTION_CANCELLED",
        entity_type="prescription",
        entity_id=prescription.id,
        details={"reason": reason},
    )

    if prescription.patient:
        create_notification(
            db=db,
            user_id=prescription.patient.id,
            title="Prescription Cancelled",
            message=f"Dr. {current_user.full_name} cancelled prescription {prescription.prescription_code or prescription.id}.",
            notification_type="PRESCRIPTION_CANCELLED",
            related_entity_id=prescription.id,
            related_entity_type="prescription",
        )

    db.commit()
    db.refresh(prescription)
    return _serialize_prescription(prescription)


@router.post(
    "/prescriptions/{prescription_id}/amend",
    response_model=PrescriptionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an amended prescription (draft when body omitted, or issued) superseding an issued prescription",
)
def amend_prescription(
    prescription_id: int,
    payload: Optional[PrescriptionAmendRequest] = Body(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    original = (
        db.query(Prescription)
        .options(joinedload(Prescription.patient))
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not original:
        raise NotFoundException("Original prescription not found.")
    if original.doctor_id != current_user.id:
        raise ForbiddenException("You can only amend your own prescriptions.")
    if original.status == PrescriptionStatus.DRAFT.value:
        raise ConflictException("Draft prescriptions should be edited directly before issuing.")

    now = datetime.now(timezone.utc)
    target_status = payload.status if payload else PrescriptionStatus.DRAFT
    is_issued = target_status == PrescriptionStatus.ISSUED
    note = (
        payload.amendment_note.strip()
        if payload and payload.amendment_note
        else f"Supersedes {original.prescription_code or f'RX-{original.id:06d}'}"
    )

    diagnosis = payload.diagnosis.strip() if payload and payload.diagnosis else original.diagnosis
    medicines = (
        [m.model_dump() for m in payload.medicines]
        if payload and payload.medicines
        else list(original.medicines or [])
    )
    clinical_notes = (
        payload.clinical_notes
        if payload and payload.clinical_notes is not None
        else original.clinical_notes
    )
    investigation_refs = (
        payload.investigation_refs
        if payload and payload.investigation_refs is not None
        else list(original.investigation_refs or [])
    )
    general_instructions = (
        payload.general_instructions
        if payload and payload.general_instructions is not None
        else original.general_instructions
    )
    dosage_instructions = (
        payload.dosage_instructions
        if payload and payload.dosage_instructions is not None
        else (general_instructions or original.dosage_instructions)
    )
    duration = (
        payload.duration
        if payload and payload.duration is not None
        else original.duration
    )
    additional_notes = (
        payload.additional_notes
        if payload and payload.additional_notes is not None
        else (clinical_notes or original.additional_notes)
    )

    amended = Prescription(
        doctor_id=current_user.id,
        patient_id=original.patient_id,
        appointment_id=original.appointment_id,
        status=target_status.value,
        diagnosis=diagnosis,
        clinical_notes=clinical_notes,
        investigation_refs=investigation_refs,
        general_instructions=general_instructions,
        medicines=medicines,
        dosage_instructions=dosage_instructions,
        duration=duration,
        additional_notes=additional_notes,
        issued_at=now if is_issued else None,
        supersedes_prescription_id=original.id,
        audit_log=_append_rx_audit(
            [],
            action="amended_copy",
            actor_name=current_user.full_name,
            note=note,
        ),
    )
    db.add(amended)
    db.flush()
    amended.prescription_code = f"RX-{amended.id:06d}"

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="PRESCRIPTION_AMENDED",
        entity_type="prescription",
        entity_id=amended.id,
        details={"supersedes_prescription_id": original.id, "status": target_status.value},
    )

    if is_issued and original.patient:
        create_notification(
            db=db,
            user_id=original.patient.id,
            title="Prescription Amended",
            message=f"Dr. {current_user.full_name} issued an amended prescription ({amended.prescription_code}).",
            notification_type="PRESCRIPTION_AMENDED",
            related_entity_id=amended.id,
            related_entity_type="prescription",
        )

    db.commit()
    db.refresh(amended)
    return _serialize_prescription(amended)


@router.get(
    "/prescriptions/my",
    response_model=List[PrescriptionResponse],
    summary="List prescriptions for the authenticated patient",
)
def get_my_prescriptions(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[PrescriptionResponse]:
    items = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(
            Prescription.patient_id == current_user.id,
            Prescription.status != PrescriptionStatus.DRAFT.value,
        )
        .order_by(Prescription.created_at.desc())
        .all()
    )
    return [_serialize_prescription(p) for p in items]


@router.get(
    "/doctors/me/prescriptions",
    response_model=List[PrescriptionResponse],
    summary="List prescriptions created by the authenticated doctor",
)
def get_doctor_prescriptions(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    patient_id: Optional[int] = Query(default=None),
    sort: Optional[str] = Query(default="newest"),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[PrescriptionResponse]:
    query = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.doctor_id == current_user.id)
    )
    if patient_id is not None:
        query = query.filter(Prescription.patient_id == patient_id)
    if status_filter and status_filter.lower() != "all":
        query = query.filter(Prescription.status == status_filter.upper())

    order_col = (
        Prescription.created_at.asc()
        if sort == "oldest"
        else Prescription.created_at.desc()
    )
    items = query.order_by(order_col).all()

    if search and search.strip():
        q = search.strip().lower()
        items = [
            p
            for p in items
            if q in p.diagnosis.lower()
            or (p.prescription_code and q in p.prescription_code.lower())
            or (p.patient and q in p.patient.full_name.lower())
            or any(q in str(m.get("name", "")).lower() for m in (p.medicines or []))
        ]

    return [_serialize_prescription(p) for p in items]


@router.get(
    "/prescriptions/{prescription_id}",
    response_model=PrescriptionResponse,
    summary="Get prescription details (patient or prescribing doctor only)",
)
def get_prescription_by_id(
    prescription_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    p = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not p:
        raise NotFoundException("Prescription not found.")
    if current_user.id not in (p.patient_id, p.doctor_id):
        raise ForbiddenException("You are not authorized to view this prescription.")
    if (
        current_user.id == p.patient_id
        and p.status == PrescriptionStatus.DRAFT.value
    ):
        raise ForbiddenException("Draft prescriptions are not accessible to patients.")
    return _serialize_prescription(p)


@router.get(
    "/prescriptions/{prescription_id}/pdf",
    summary="Download or view prescription as a PDF",
)
def download_prescription_pdf(
    prescription_id: int,
    inline: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    p = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not p:
        raise NotFoundException("Prescription not found.")
    if current_user.id not in (p.patient_id, p.doctor_id):
        raise ForbiddenException("You are not authorized to download this prescription.")
    if (
        current_user.id == p.patient_id
        and p.status == PrescriptionStatus.DRAFT.value
    ):
        raise ForbiddenException("Draft prescriptions cannot be downloaded by patients.")

    doc_prof = p.doctor.doctor_profile if p.doctor else None
    pdf_bytes = generate_prescription_pdf(
        prescription_id=p.id,
        doctor_name=p.doctor.full_name if p.doctor else "Doctor",
        doctor_specialization=doc_prof.specialization if doc_prof else None,
        doctor_qualification=doc_prof.qualification if doc_prof else None,
        patient_name=p.patient.full_name if p.patient else "Patient",
        issued_at=(p.issued_at or p.created_at).strftime("%Y-%m-%d %H:%M UTC"),
        diagnosis=p.diagnosis,
        medicines=p.medicines,
        dosage_instructions=p.dosage_instructions or p.general_instructions,
        duration=p.duration,
        additional_notes=p.additional_notes or p.clinical_notes,
    )
    disposition = "inline" if inline else "attachment"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="healbytes-prescription-{p.id}.pdf"'
        },
    )
