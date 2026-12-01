from fastapi import APIRouter, Depends, status
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.exceptions import (
    ConflictException,
    UnauthorizedException,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.database.session import get_db
from app.models.doctor_profile import DoctorProfile, VerificationStatus
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.schemas.auth import (
    DoctorRegisterRequest,
    LoginRequest,
    PatientRegisterRequest,
    RefreshTokenRequest,
    TokenResponse,
    UserResponse,
)
from app.schemas.common import MessageResponse
from app.services.email_service import email_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _issue_tokens(user: User) -> TokenResponse:
    access_token = create_access_token(subject=str(user.id), role=user.role.value)
    refresh_token = create_refresh_token(subject=str(user.id), role=user.role.value)
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/register/patient",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new patient account",
)
def register_patient(
    payload: PatientRegisterRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    normalized_email = payload.email.lower().strip()
    if db.query(User).filter(User.email == normalized_email).first():
        raise ConflictException("An account with this email already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip(),
        hashed_password=hash_password(payload.password),
        role=UserRole.PATIENT,
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = PatientProfile(
        user_id=user.id,
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        blood_group=payload.blood_group,
        address=payload.address,
        emergency_contact=payload.emergency_contact,
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    email_service.send_patient_welcome(to_email=user.email, patient_name=user.full_name)
    return _issue_tokens(user)


@router.post(
    "/register/doctor",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new doctor account",
)
def register_doctor(
    payload: DoctorRegisterRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    normalized_email = payload.email.lower().strip()
    if db.query(User).filter(User.email == normalized_email).first():
        raise ConflictException("An account with this email already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip(),
        hashed_password=hash_password(payload.password),
        role=UserRole.DOCTOR,
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = DoctorProfile(
        user_id=user.id,
        specialization=payload.specialization.strip(),
        qualification=payload.qualification.strip(),
        experience_years=payload.experience_years,
        consultation_fee=payload.consultation_fee,
        bio=payload.bio,
        clinic_address=payload.clinic_address,
        consultation_modes=payload.consultation_modes,
        verification_status=VerificationStatus.VERIFIED.value,
    )
    db.add(profile)
    db.commit()
    db.refresh(user)

    return _issue_tokens(user)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Authenticate user and return JWT tokens",
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    normalized_email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise UnauthorizedException("Invalid email or password.")
    if not user.is_active:
        raise UnauthorizedException("Account is inactive.")
    return _issue_tokens(user)


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get current authenticated user",
)
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Refresh access token using a valid refresh token",
)
def refresh_token(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> TokenResponse:
    try:
        decoded = decode_token(payload.refresh_token)
    except JWTError:
        raise UnauthorizedException("Invalid or expired refresh token.")

    if decoded.get("type") != "refresh":
        raise UnauthorizedException("Invalid token type; refresh token required.")

    user_id = decoded.get("sub")
    if not user_id:
        raise UnauthorizedException("Invalid refresh token payload.")

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise UnauthorizedException("User not found or inactive.")

    return _issue_tokens(user)


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Logout current user",
)
def logout(current_user: User = Depends(get_current_user)) -> MessageResponse:
    return MessageResponse(
        success=True,
        message="Logged out successfully. Discard client tokens.",
    )
