from typing import List

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_doctor, require_patient
from app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.prescription import Prescription
from app.models.user import User, UserRole
from app.schemas.prescription import (
    PrescriptionCreateRequest,
    PrescriptionDoctorInfo,
    PrescriptionResponse,
)
from app.services.email_service import email_service
from app.services.notification_service import create_notification
from app.utils.pdf_generator import generate_prescription_pdf

router = APIRouter(tags=["Prescriptions"])


def _serialize_prescription(p: Prescription) -> PrescriptionResponse:
    res = PrescriptionResponse.model_validate(p)
    if p.doctor:
        doc_prof = p.doctor.doctor_profile
        res.doctor = PrescriptionDoctorInfo(
            id=p.doctor.id,
            full_name=p.doctor.full_name,
            specialization=doc_prof.specialization if doc_prof else None,
            qualification=doc_prof.qualification if doc_prof else None,
        )
    return res


@router.post(
    "/prescriptions",
    response_model=PrescriptionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Doctor creates a prescription for a patient",
)
def create_prescription(
    payload: PrescriptionCreateRequest,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PrescriptionResponse:
    patient = (
        db.query(User)
        .filter(User.id == payload.patient_id, User.role == UserRole.PATIENT)
        .first()
    )
    if not patient:
        raise NotFoundException("Patient not found.")

    if payload.appointment_id is not None:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == payload.appointment_id)
            .first()
        )
        if not appt:
            raise NotFoundException("Appointment not found.")
        if appt.doctor_id != current_user.id or appt.patient_id != patient.id:
            raise ForbiddenException(
                "Appointment does not match this doctor and patient."
            )
    else:
        has_care = (
            db.query(Appointment.id)
            .filter(
                Appointment.doctor_id == current_user.id,
                Appointment.patient_id == patient.id,
            )
            .first()
        )
        if not has_care:
            raise BadRequestException(
                "Doctor must have an appointment relationship with the patient to issue a prescription."
            )

    prescription = Prescription(
        doctor_id=current_user.id,
        patient_id=patient.id,
        appointment_id=payload.appointment_id,
        diagnosis=payload.diagnosis.strip(),
        medicines=[m.model_dump() for m in payload.medicines],
        dosage_instructions=payload.dosage_instructions,
        duration=payload.duration,
        additional_notes=payload.additional_notes,
    )
    db.add(prescription)
    db.flush()

    create_notification(
        db=db,
        user_id=patient.id,
        title="New Prescription Issued",
        message=f"Dr. {current_user.full_name} issued a new prescription (#{prescription.id}).",
        notification_type="PRESCRIPTION_ISSUED",
        related_entity_id=prescription.id,
        related_entity_type="prescription",
    )

    db.commit()
    db.refresh(prescription)

    email_service.send_prescription_issued(
        to_email=patient.email,
        patient_name=patient.full_name,
        doctor_name=current_user.full_name,
        prescription_id=prescription.id,
    )

    return _serialize_prescription(prescription)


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
        .options(joinedload(Prescription.doctor).joinedload(User.doctor_profile))
        .filter(Prescription.patient_id == current_user.id)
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
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[PrescriptionResponse]:
    items = (
        db.query(Prescription)
        .options(joinedload(Prescription.doctor).joinedload(User.doctor_profile))
        .filter(Prescription.doctor_id == current_user.id)
        .order_by(Prescription.created_at.desc())
        .all()
    )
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
        .options(joinedload(Prescription.doctor).joinedload(User.doctor_profile))
        .filter(Prescription.id == prescription_id)
        .first()
    )
    if not p:
        raise NotFoundException("Prescription not found.")
    if current_user.id not in (p.patient_id, p.doctor_id):
        raise ForbiddenException("You are not authorized to view this prescription.")
    return _serialize_prescription(p)


@router.get(
    "/prescriptions/{prescription_id}/pdf",
    summary="Download prescription as a PDF",
)
def download_prescription_pdf(
    prescription_id: int,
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

    doc_prof = p.doctor.doctor_profile if p.doctor else None
    pdf_bytes = generate_prescription_pdf(
        prescription_id=p.id,
        doctor_name=p.doctor.full_name if p.doctor else "Doctor",
        doctor_specialization=doc_prof.specialization if doc_prof else None,
        doctor_qualification=doc_prof.qualification if doc_prof else None,
        patient_name=p.patient.full_name if p.patient else "Patient",
        issued_at=p.created_at.strftime("%Y-%m-%d %H:%M UTC"),
        diagnosis=p.diagnosis,
        medicines=p.medicines,
        dosage_instructions=p.dosage_instructions,
        duration=p.duration,
        additional_notes=p.additional_notes,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="healbytes-prescription-{p.id}.pdf"'
        },
    )
