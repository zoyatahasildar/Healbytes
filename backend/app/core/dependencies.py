from typing import Optional

from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ForbiddenException, UnauthorizedException
from app.core.security import decode_token
from app.database.session import get_db
from app.models.user import User, UserRole

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_PREFIX}/auth/login",
    auto_error=False,
)


def get_user_from_token(token: str, db: Session) -> User:
    """Validate a JWT access token and return the corresponding active User."""
    try:
        payload = decode_token(token)
    except JWTError:
        raise UnauthorizedException("Invalid or expired authentication token.")

    if payload.get("type") != "access":
        raise UnauthorizedException("Invalid token type.")

    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedException("Invalid authentication token payload.")

    try:
        uid = int(user_id)
    except (TypeError, ValueError):
        raise UnauthorizedException("Invalid user identifier in token.")

    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise UnauthorizedException("User account not found.")
    if not user.is_active:
        raise UnauthorizedException("User account is inactive.")
    return user


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Dependency returning the authenticated user or raising 401."""
    if not token:
        raise UnauthorizedException("Authentication credentials were not provided.")
    return get_user_from_token(token, db)


def require_doctor(current_user: User = Depends(get_current_user)) -> User:
    """Dependency ensuring the authenticated user is a DOCTOR."""
    if current_user.role != UserRole.DOCTOR:
        raise ForbiddenException("Doctor privileges are required for this action.")
    return current_user


def require_patient(current_user: User = Depends(get_current_user)) -> User:
    """Dependency ensuring the authenticated user is a PATIENT."""
    if current_user.role != UserRole.PATIENT:
        raise ForbiddenException("Patient privileges are required for this action.")
    return current_user
