import enum
from datetime import date, datetime, time
from typing import Any, Dict, List

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Index, Integer, JSON, String, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, utc_now


class SlotStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    REQUESTED = "REQUESTED"
    BOOKED = "BOOKED"
    BLOCKED = "BLOCKED"


class AvailabilitySlot(Base):
    __tablename__ = "availability_slots"
    __table_args__ = (
        Index("ix_availability_doctor_date", "doctor_id", "date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    slot_duration: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[SlotStatus] = mapped_column(
        Enum(SlotStatus, name="slot_status_enum"),
        default=SlotStatus.AVAILABLE,
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    doctor = relationship("User", foreign_keys=[doctor_id])
    appointments = relationship("Appointment", back_populates="availability_slot")


class DoctorAvailabilityConfig(Base):
    __tablename__ = "doctor_availability_configs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    timezone: Mapped[str] = mapped_column(
        String(80), default="UTC", server_default="UTC", nullable=False
    )
    slot_duration_minutes: Mapped[int] = mapped_column(
        Integer, default=30, server_default="30", nullable=False
    )
    weekly_schedule: Mapped[List[Dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    date_overrides: Mapped[List[Dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    unavailable_dates: Mapped[List[Dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    doctor = relationship("User", foreign_keys=[doctor_id])
