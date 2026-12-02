import enum
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import Boolean, ForeignKey, Integer, JSON, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin


class VerificationStatus(str, enum.Enum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class DoctorProfile(Base, TimestampMixin):
    __tablename__ = "doctor_profiles"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    specialization: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    qualification: Mapped[str] = mapped_column(String(255), nullable=False)
    experience_years: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    consultation_fee: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), default=Decimal("0.00"), nullable=False
    )
    profile_image: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    clinic_address: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    consultation_modes: Mapped[List[str]] = mapped_column(
        JSON, default=lambda: ["IN_PERSON", "VIRTUAL"], nullable=False
    )
    verification_status: Mapped[str] = mapped_column(
        String(30), default=VerificationStatus.VERIFIED.value, nullable=False
    )
    is_online: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )
    is_test_account: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )

    user = relationship("User", back_populates="doctor_profile")
