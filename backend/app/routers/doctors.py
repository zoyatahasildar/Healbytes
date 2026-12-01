from datetime import date
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import require_doctor
from app.core.exceptions import NotFoundException
from app.database.session import get_db
from app.models.availability import AvailabilitySlot, SlotStatus
from app.models.doctor_profile import DoctorProfile
from app.models.user import User, UserRole
from app.schemas.doctor import (
    DoctorProfileResponse,
    DoctorProfileUpdate,
    DoctorSlotSummary,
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
        available_slots=[DoctorSlotSummary.model_validate(s) for s in slots],
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get(
    "",
    response_model=List[DoctorProfileResponse],
    summary="List all active doctors",
)
def list_doctors(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
) -> List[DoctorProfileResponse]:
    doctors = (
        db.query(User)
        .options(joinedload(User.doctor_profile))
        .filter(User.role == UserRole.DOCTOR, User.is_active.is_(True))
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [
        _build_doctor_response(db, doc, doc.doctor_profile)
        for doc in doctors
        if doc.doctor_profile is not None
    ]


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
        .filter(User.role == UserRole.DOCTOR, User.is_active.is_(True))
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

    doctors = query.all()
    results: List[DoctorProfileResponse] = []
    for doc in doctors:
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
    )
    for field in profile_fields:
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val)

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)
    return _build_doctor_response(db, current_user, profile)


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
