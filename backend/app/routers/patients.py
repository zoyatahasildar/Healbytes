from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_patient
from app.core.exceptions import ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.medical_record import MedicalRecord
from app.models.patient_profile import PatientProfile
from app.models.prescription import Prescription, PrescriptionStatus
from app.models.user import User, UserRole
from app.schemas.appointment import AppointmentParticipant, AppointmentResponse
from app.schemas.file import MedicalRecordResponse
from app.schemas.patient import PatientProfileResponse, PatientProfileUpdate
from app.schemas.prescription import PrescriptionDoctorInfo, PrescriptionResponse

router = APIRouter(prefix="/patients", tags=["Patients"])


def _build_patient_response(user: User, profile: PatientProfile) -> PatientProfileResponse:
    return PatientProfileResponse(
        id=profile.id,
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        date_of_birth=profile.date_of_birth,
        gender=profile.gender,
        blood_group=profile.blood_group,
        address=profile.address,
        emergency_contact=profile.emergency_contact,
        medical_notes=profile.medical_notes,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get(
    "/me/profile",
    response_model=PatientProfileResponse,
    summary="Get authenticated patient's profile",
)
def get_my_patient_profile(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> PatientProfileResponse:
    profile = (
        db.query(PatientProfile)
        .filter(PatientProfile.user_id == current_user.id)
        .first()
    )
    if not profile:
        raise NotFoundException("Patient profile not found.")
    return _build_patient_response(current_user, profile)


@router.put(
    "/me/profile",
    response_model=PatientProfileResponse,
    summary="Update authenticated patient's profile",
)
def update_my_patient_profile(
    payload: PatientProfileUpdate,
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> PatientProfileResponse:
    profile = (
        db.query(PatientProfile)
        .filter(PatientProfile.user_id == current_user.id)
        .first()
    )
    if not profile:
        raise NotFoundException("Patient profile not found.")

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()

    for field in (
        "date_of_birth",
        "gender",
        "blood_group",
        "address",
        "emergency_contact",
        "medical_notes",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val)

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)
    return _build_patient_response(current_user, profile)


@router.get(
    "/me/appointments",
    response_model=List[AppointmentResponse],
    summary="Get authenticated patient's appointments",
)
def get_my_appointments(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    appointments = (
        db.query(Appointment)
        .filter(Appointment.patient_id == current_user.id)
        .order_by(Appointment.appointment_date.desc(), Appointment.start_time.desc())
        .all()
    )
    results = []
    for appt in appointments:
        item = AppointmentResponse.model_validate(appt)
        if appt.patient:
            item.patient = AppointmentParticipant(
                id=appt.patient.id,
                full_name=appt.patient.full_name,
                email=appt.patient.email,
                phone=appt.patient.phone,
            )
        if appt.doctor:
            item.doctor = AppointmentParticipant(
                id=appt.doctor.id,
                full_name=appt.doctor.full_name,
                email=appt.doctor.email,
                phone=appt.doctor.phone,
            )
        results.append(item)
    return results


@router.get(
    "/me/medical-records",
    response_model=List[MedicalRecordResponse],
    summary="Get authenticated patient's medical records",
)
def get_my_medical_records(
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
    "/me/prescriptions",
    response_model=List[PrescriptionResponse],
    summary="Get authenticated patient's prescriptions",
)
def get_my_prescriptions(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[PrescriptionResponse]:
    prescriptions = (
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
    results = []
    for p in prescriptions:
        item = PrescriptionResponse.model_validate(p)
        item.patient_name = p.patient.full_name if p.patient else None
        if p.doctor and p.doctor.doctor_profile:
            item.doctor = PrescriptionDoctorInfo(
                id=p.doctor.id,
                full_name=p.doctor.full_name,
                specialization=p.doctor.doctor_profile.specialization,
                qualification=p.doctor.doctor_profile.qualification,
            )
        results.append(item)
    return results


@router.get(
    "/{patient_id}",
    response_model=PatientProfileResponse,
    summary="Get patient profile (self or authorized doctor with care relationship)",
)
def get_patient_by_id(
    patient_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientProfileResponse:
    if current_user.role == UserRole.PATIENT:
        if current_user.id != patient_id:
            raise ForbiddenException("Patients cannot view other patients' private data.")
    elif current_user.role == UserRole.DOCTOR:
        has_relationship = (
            db.query(Appointment.id)
            .filter(
                Appointment.doctor_id == current_user.id,
                Appointment.patient_id == patient_id,
            )
            .first()
        )
        if not has_relationship:
            raise ForbiddenException(
                "No authorized appointment or care relationship exists with this patient."
            )

    patient = (
        db.query(User)
        .filter(User.id == patient_id, User.role == UserRole.PATIENT)
        .first()
    )
    if not patient or not patient.patient_profile:
        raise NotFoundException("Patient not found.")
    return _build_patient_response(patient, patient.patient_profile)
