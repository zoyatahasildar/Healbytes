from datetime import date
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import require_doctor
from app.core.exceptions import NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment
from app.models.availability import AvailabilitySlot, SlotStatus
from app.models.doctor_profile import DoctorProfile
from app.models.medical_record import MedicalRecord
from app.models.prescription import Prescription
from app.models.user import User, UserRole
from app.schemas.appointment import AppointmentParticipant, AppointmentResponse
from app.schemas.doctor import (
    DoctorOnlineStatusUpdate,
    DoctorProfileResponse,
    DoctorProfileUpdate,
    DoctorSlotSummary,
)
from app.schemas.file import MedicalRecordResponse
from app.schemas.patient import (
    DoctorPatientRecordResponse,
    PaginatedDoctorPatientsResponse,
)
from app.schemas.prescription import PrescriptionDoctorInfo, PrescriptionResponse
from app.services.doctor_patient_service import (
    ensure_doctor_patient_relationship,
    get_doctor_patient_detail,
    list_doctor_patients,
)

router = APIRouter(prefix="/doctors", tags=["Doctors"])


def _build_doctor_response(
    db: Session, user: User, profile: DoctorProfile
) -> DoctorProfileResponse:
    today = date.today()
    slots = (
        db.query(AvailabilitySlot)
        .filter(
            AvailabilitySlot.doctor_id == user.id,
            AvailabilitySlot.status == SlotStatus.AVAILABLE,
            AvailabilitySlot.date >= today,
        )
        .order_by(AvailabilitySlot.date.asc(), AvailabilitySlot.start_time.asc())
        .limit(20)
        .all()
    )
    return DoctorProfileResponse(
        id=profile.id,
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        specialization=profile.specialization,
        qualification=profile.qualification,
        experience_years=profile.experience_years,
        consultation_fee=profile.consultation_fee,
        profile_image=profile.profile_image,
        bio=profile.bio,
        clinic_address=profile.clinic_address,
        consultation_modes=profile.consultation_modes,
        verification_status=profile.verification_status,
        is_online=profile.is_online,
        available_slots=[DoctorSlotSummary.model_validate(s) for s in slots],
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get(
    "",
    response_model=List[DoctorProfileResponse],
    summary="List all active public doctors",
)
def list_doctors(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
) -> List[DoctorProfileResponse]:
    doctors = (
        db.query(User)
        .join(DoctorProfile, DoctorProfile.user_id == User.id)
        .options(joinedload(User.doctor_profile))
        .filter(
            User.role == UserRole.DOCTOR,
            User.is_active.is_(True),
            DoctorProfile.is_test_account.is_(False),
        )
        .order_by(User.id.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    seen_ids = set()
    results: List[DoctorProfileResponse] = []
    for doc in doctors:
        if doc.id in seen_ids or doc.doctor_profile is None:
            continue
        seen_ids.add(doc.id)
        results.append(_build_doctor_response(db, doc, doc.doctor_profile))
    return results


@router.get(
    "/search",
    response_model=List[DoctorProfileResponse],
    summary="Search doctors by name, specialization, fee, mode, or available date",
)
def search_doctors(
    name: Optional[str] = Query(default=None),
    specialization: Optional[str] = Query(default=None),
    min_fee: Optional[Decimal] = Query(default=None, ge=0),
    max_fee: Optional[Decimal] = Query(default=None, ge=0),
    consultation_mode: Optional[str] = Query(default=None),
    available_date: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[DoctorProfileResponse]:
    query = (
        db.query(User)
        .join(DoctorProfile, DoctorProfile.user_id == User.id)
        .options(joinedload(User.doctor_profile))
        .filter(
            User.role == UserRole.DOCTOR,
            User.is_active.is_(True),
            DoctorProfile.is_test_account.is_(False),
        )
    )

    if name:
        query = query.filter(User.full_name.ilike(f"%{name.strip()}%"))
    if specialization:
        query = query.filter(
            DoctorProfile.specialization.ilike(f"%{specialization.strip()}%")
        )
    if min_fee is not None:
        query = query.filter(DoctorProfile.consultation_fee >= min_fee)
    if max_fee is not None:
        query = query.filter(DoctorProfile.consultation_fee <= max_fee)

    if available_date is not None:
        slot_doctor_ids = (
            db.query(AvailabilitySlot.doctor_id)
            .filter(
                AvailabilitySlot.date == available_date,
                AvailabilitySlot.status == SlotStatus.AVAILABLE,
            )
            .distinct()
        )
        query = query.filter(User.id.in_(slot_doctor_ids))

    doctors = query.order_by(User.id.asc()).all()
    seen_ids = set()
    results: List[DoctorProfileResponse] = []
    for doc in doctors:
        if doc.id in seen_ids:
            continue
        seen_ids.add(doc.id)
        profile = doc.doctor_profile
        if not profile:
            continue
        if consultation_mode:
            mode_upper = consultation_mode.strip().upper()
            if mode_upper not in [m.upper() for m in profile.consultation_modes]:
                continue
        results.append(_build_doctor_response(db, doc, profile))
    return results


@router.get(
    "/me/profile",
    response_model=DoctorProfileResponse,
    summary="Get authenticated doctor's profile",
)
def get_my_doctor_profile(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorProfileResponse:
    profile = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.user_id == current_user.id)
        .first()
    )
    if not profile:
        raise NotFoundException("Doctor profile not found.")
    return _build_doctor_response(db, current_user, profile)


@router.put(
    "/me/profile",
    response_model=DoctorProfileResponse,
    summary="Update authenticated doctor's profile",
)
def update_my_doctor_profile(
    payload: DoctorProfileUpdate,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorProfileResponse:
    profile = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.user_id == current_user.id)
        .first()
    )
    if not profile:
        raise NotFoundException("Doctor profile not found.")

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()

    profile_fields = (
        "specialization",
        "qualification",
        "experience_years",
        "consultation_fee",
        "profile_image",
        "bio",
        "clinic_address",
        "consultation_modes",
        "is_online",
    )
    for field in profile_fields:
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val)

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)
    return _build_doctor_response(db, current_user, profile)


@router.patch(
    "/me/online-status",
    response_model=DoctorProfileResponse,
    summary="Toggle authenticated doctor's online/offline availability",
)
def update_my_online_status(
    payload: DoctorOnlineStatusUpdate,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorProfileResponse:
    profile = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.user_id == current_user.id)
        .first()
    )
    if not profile:
        raise NotFoundException("Doctor profile not found.")
    profile.is_online = payload.is_online
    db.commit()
    db.refresh(current_user)
    db.refresh(profile)
    return _build_doctor_response(db, current_user, profile)


@router.get(
    "/me/patients",
    response_model=PaginatedDoctorPatientsResponse,
    summary="List patients with an active or past appointment relationship with this doctor",
)
def get_my_patients(
    search: Optional[str] = Query(default=None),
    filter: Optional[str] = Query(default=None),
    sort: Optional[str] = Query(default="name_asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> PaginatedDoctorPatientsResponse:
    return list_doctor_patients(
        db,
        doctor=current_user,
        search=search,
        filter_by=filter,
        sort_by=sort,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/me/patients/{patient_id}",
    response_model=DoctorPatientRecordResponse,
    summary="Get detailed clinical patient record for an authorized doctor",
)
def get_my_patient_detail(
    patient_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorPatientRecordResponse:
    return get_doctor_patient_detail(db, doctor=current_user, patient_id=patient_id)


@router.get(
    "/me/patients/{patient_id}/appointments",
    response_model=List[AppointmentResponse],
    summary="List appointments between the authenticated doctor and patient",
)
def get_my_patient_appointments(
    patient_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    ensure_doctor_patient_relationship(db, current_user.id, patient_id)
    appointments = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(
            Appointment.doctor_id == current_user.id,
            Appointment.patient_id == patient_id,
        )
        .order_by(Appointment.appointment_date.desc(), Appointment.start_time.desc())
        .all()
    )
    results = []
    for a in appointments:
        item = AppointmentResponse.model_validate(a)
        if a.patient:
            item.patient = AppointmentParticipant.model_validate(a.patient)
        if a.doctor:
            item.doctor = AppointmentParticipant.model_validate(a.doctor)
        results.append(item)
    return results


@router.get(
    "/me/patients/{patient_id}/medical-records",
    response_model=List[MedicalRecordResponse],
    summary="List medical records for a patient under this doctor's care",
)
def get_my_patient_medical_records(
    patient_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[MedicalRecordResponse]:
    ensure_doctor_patient_relationship(db, current_user.id, patient_id)
    records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == patient_id)
        .order_by(MedicalRecord.created_at.desc())
        .all()
    )
    return [MedicalRecordResponse.model_validate(r) for r in records]


@router.get(
    "/me/patients/{patient_id}/prescriptions",
    response_model=List[PrescriptionResponse],
    summary="List prescriptions for a patient under this doctor's care",
)
def get_my_patient_prescriptions(
    patient_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[PrescriptionResponse]:
    ensure_doctor_patient_relationship(db, current_user.id, patient_id)
    prescriptions = (
        db.query(Prescription)
        .options(
            joinedload(Prescription.doctor).joinedload(User.doctor_profile),
            joinedload(Prescription.patient),
        )
        .filter(
            Prescription.doctor_id == current_user.id,
            Prescription.patient_id == patient_id,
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
    "/{doctor_id}",
    response_model=DoctorProfileResponse,
    summary="Get doctor profile by doctor user ID",
)
def get_doctor_by_id(
    doctor_id: int,
    db: Session = Depends(get_db),
) -> DoctorProfileResponse:
    doctor = (
        db.query(User)
        .options(joinedload(User.doctor_profile))
        .filter(
            User.id == doctor_id,
            User.role == UserRole.DOCTOR,
            User.is_active.is_(True),
        )
        .first()
    )
    if not doctor or not doctor.doctor_profile:
        raise NotFoundException("Doctor not found.")
    return _build_doctor_response(db, doctor, doctor.doctor_profile)
