import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, status
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.exceptions import (
    BadRequestException,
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
from app.models.password_reset import PasswordResetToken
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.schemas.auth import (
    ChangePasswordRequest,
    DoctorRegisterRequest,
    ForgotPasswordRequest,
    LoginRequest,
    PatientRegisterRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)
from app.schemas.common import MessageResponse
from app.services.audit_service import record_audit_log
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


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Request a password reset link",
)
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
) -> MessageResponse:
    normalized_email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email, User.is_active.is_(True)).first()
    if user:
        raw_token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
        reset_entry = PasswordResetToken(
            user_id=user.id,
            token_hash=_hash_reset_token(raw_token),
            expires_at=expires_at,
        )
        db.add(reset_entry)
        record_audit_log(
            db,
            actor_id=user.id,
            action="PASSWORD_RESET_REQUESTED",
            entity_type="user",
            entity_id=user.id,
        )
        db.commit()

        reset_path = (
            "/doctor/forgot-password"
            if user.role == UserRole.DOCTOR
            else "/patient/forgot-password"
        )
        reset_url = f"{settings.FRONTEND_URL}{reset_path}?token={raw_token}"
        email_service.send_password_reset(
            to_email=user.email,
            full_name=user.full_name,
            reset_url=reset_url,
        )

    return MessageResponse(
        success=True,
        message="If an account matches this email, password reset instructions have been sent.",
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Complete a password reset using a valid reset token",
)
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
) -> MessageResponse:
    token_hash = _hash_reset_token(payload.token.strip())
    entry = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not entry:
        raise BadRequestException("Invalid or already used password reset token.")

    expires_at = entry.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        raise BadRequestException("Password reset token has expired.")

    user = db.query(User).filter(User.id == entry.user_id, User.is_active.is_(True)).first()
    if not user:
        raise BadRequestException("Associated user account is unavailable.")

    user.hashed_password = hash_password(payload.new_password)
    entry.used_at = now
    record_audit_log(
        db,
        actor_id=user.id,
        action="PASSWORD_RESET_COMPLETED",
        entity_type="user",
        entity_id=user.id,
    )
    db.commit()
    return MessageResponse(
        success=True,
        message="Password has been reset successfully. You may now sign in.",
    )


@router.post(
    "/change-password",
    response_model=MessageResponse,
    summary="Change password for the currently authenticated user",
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise UnauthorizedException("Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise BadRequestException("New password must be different from your current password.")

    current_user.hashed_password = hash_password(payload.new_password)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="PASSWORD_CHANGED",
        entity_type="user",
        entity_id=current_user.id,
    )
    db.commit()
    return MessageResponse(
        success=True,
        message="Your password has been updated successfully.",
    )
