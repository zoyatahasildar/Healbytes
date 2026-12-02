from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.models.appointment import Appointment, AppointmentStatus, ConsultationType
from app.models.availability import AvailabilitySlot, SlotStatus
from app.models.doctor_profile import DoctorProfile
from app.models.user import User, UserRole
from app.services.audit_service import record_audit_log
from app.services.email_service import email_service
from app.services.meeting_service import generate_meeting_link
from app.services.notification_service import create_notification

ALLOWED_TRANSITIONS = {
    AppointmentStatus.PENDING: {
        AppointmentStatus.APPROVED,
        AppointmentStatus.REJECTED,
        AppointmentStatus.CANCELLED,
    },
    AppointmentStatus.APPROVED: {
        AppointmentStatus.IN_PROGRESS,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.RESCHEDULE_REQUESTED,
        AppointmentStatus.RESCHEDULED,
    },
    AppointmentStatus.IN_PROGRESS: {
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
    },
    AppointmentStatus.RESCHEDULE_REQUESTED: {
        AppointmentStatus.RESCHEDULED,
        AppointmentStatus.APPROVED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.REJECTED,
    },
    AppointmentStatus.RESCHEDULED: {
        AppointmentStatus.APPROVED,
        AppointmentStatus.IN_PROGRESS,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.RESCHEDULE_REQUESTED,
    },
    AppointmentStatus.REJECTED: set(),
    AppointmentStatus.CANCELLED: set(),
    AppointmentStatus.COMPLETED: set(),
}


def _check_patient_overlap(
    db: Session,
    *,
    patient_id: int,
    appt_date: date,
    start_time,
    end_time,
    exclude_appointment_id: Optional[int] = None,
) -> None:
    query = db.query(Appointment).filter(
        Appointment.patient_id == patient_id,
        Appointment.appointment_date == appt_date,
        Appointment.start_time < end_time,
        Appointment.end_time > start_time,
        Appointment.status.in_(
            [
                AppointmentStatus.PENDING,
                AppointmentStatus.APPROVED,
                AppointmentStatus.IN_PROGRESS,
                AppointmentStatus.RESCHEDULE_REQUESTED,
                AppointmentStatus.RESCHEDULED,
            ]
        ),
    )
    if exclude_appointment_id is not None:
        query = query.filter(Appointment.id != exclude_appointment_id)
    if query.first():
        raise ConflictException(
            "You already have another active appointment overlapping this time window."
        )


def validate_status_transition(
    current: AppointmentStatus, target: AppointmentStatus
) -> None:
    if target not in ALLOWED_TRANSITIONS.get(current, set()):
        raise ConflictException(
            f"Cannot transition appointment from {current.value} to {target.value}."
        )


def _lock_slot_query(db: Session, slot_id: int) -> Optional[AvailabilitySlot]:
    query = db.query(AvailabilitySlot).filter(AvailabilitySlot.id == slot_id)
    if db.bind and db.bind.dialect.name != "sqlite":
        query = query.with_for_update()
    return query.first()


def request_appointment(
    db: Session,
    patient: User,
    doctor_id: int,
    slot_id: int,
    consultation_type: ConsultationType,
    reason_for_visit: Optional[str],
) -> Appointment:
    doctor = (
        db.query(User)
        .filter(User.id == doctor_id, User.role == UserRole.DOCTOR, User.is_active.is_(True))
        .first()
    )
    if not doctor:
        raise NotFoundException("Doctor not found.")

    doc_profile = (
        db.query(DoctorProfile).filter(DoctorProfile.user_id == doctor.id).first()
    )
    if doc_profile and consultation_type.value not in doc_profile.consultation_modes:
        raise BadRequestException(
            f"Doctor does not support {consultation_type.value} consultations."
        )

    slot = _lock_slot_query(db, slot_id)
    if not slot or slot.doctor_id != doctor.id:
        raise NotFoundException("Availability slot not found for this doctor.")

    today = date.today()
    if slot.date < today:
        raise BadRequestException("Cannot book an appointment in the past.")
    if slot.date == today and slot.start_time <= datetime.now().time():
        raise BadRequestException("Cannot book a slot whose start time has already passed.")

    if slot.status != SlotStatus.AVAILABLE:
        raise ConflictException("Selected slot is no longer available.")

    existing_active = (
        db.query(Appointment)
        .filter(
            Appointment.patient_id == patient.id,
            Appointment.availability_slot_id == slot.id,
            Appointment.status.in_(
                [
                    AppointmentStatus.PENDING,
                    AppointmentStatus.APPROVED,
                    AppointmentStatus.RESCHEDULE_REQUESTED,
                    AppointmentStatus.RESCHEDULED,
                ]
            ),
        )
        .first()
    )
    if existing_active:
        raise ConflictException("You already have an active request for this slot.")

    _check_patient_overlap(
        db,
        patient_id=patient.id,
        appt_date=slot.date,
        start_time=slot.start_time,
        end_time=slot.end_time,
    )

    slot.status = SlotStatus.REQUESTED
    appointment = Appointment(
        patient_id=patient.id,
        doctor_id=doctor.id,
        availability_slot_id=slot.id,
        appointment_date=slot.date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        consultation_type=consultation_type,
        status=AppointmentStatus.PENDING,
        reason_for_visit=reason_for_visit,
    )
    db.add(appointment)
    db.flush()
    record_audit_log(
        db,
        actor_id=patient.id,
        action="APPOINTMENT_REQUESTED",
        entity_type="appointment",
        entity_id=appointment.id,
        details={"doctor_id": doctor.id, "slot_id": slot.id},
    )

    create_notification(
        db=db,
        user_id=doctor.id,
        title="New Appointment Request",
        message=(
            f"{patient.full_name} requested a {consultation_type.value} appointment "
            f"on {slot.date.isoformat()} at {slot.start_time.strftime('%H:%M')}."
        ),
        notification_type="APPOINTMENT_REQUESTED",
        related_entity_id=appointment.id,
        related_entity_type="appointment",
    )
    create_notification(
        db=db,
        user_id=patient.id,
        title="Appointment Booked",
        message=(
            f"Your {consultation_type.value.lower().replace('_', '-')} appointment request with "
            f"Dr. {doctor.full_name} on {slot.date.isoformat()} at {slot.start_time.strftime('%H:%M')} was submitted."
        ),
        notification_type="APPOINTMENT_BOOKED",
        related_entity_id=appointment.id,
        related_entity_type="appointment",
    )

    db.commit()
    db.refresh(appointment)

    email_service.send_appointment_request_to_doctor(
        doctor_email=doctor.email,
        doctor_name=doctor.full_name,
        patient_name=patient.full_name,
        appt_date=appointment.appointment_date,
        appt_time=appointment.start_time,
        consultation_type=appointment.consultation_type.value,
        reason=appointment.reason_for_visit,
    )

    return appointment


def approve_appointment(
    db: Session,
    doctor: User,
    appointment_id: int,
    meeting_link: Optional[str] = None,
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only approve your own appointments.")

    validate_status_transition(appointment.status, AppointmentStatus.APPROVED)

    if appointment.availability_slot_id:
        slot = _lock_slot_query(db, appointment.availability_slot_id)
        if not slot or slot.status not in (SlotStatus.REQUESTED, SlotStatus.AVAILABLE):
            raise ConflictException("Slot is no longer available for approval.")
        slot.status = SlotStatus.BOOKED

    appointment.status = AppointmentStatus.APPROVED
    cleaned_link = meeting_link.strip() if meeting_link else None
    if cleaned_link:
        appointment.meeting_link = cleaned_link
    elif (
        appointment.consultation_type == ConsultationType.VIRTUAL
        and not appointment.meeting_link
    ):
        appointment.meeting_link = generate_meeting_link(appointment.id)

    record_audit_log(
        db,
        actor_id=doctor.id,
        action="APPOINTMENT_APPROVED",
        entity_type="appointment",
        entity_id=appointment.id,
    )

    patient = db.query(User).filter(User.id == appointment.patient_id).first()
    if patient:
        create_notification(
            db=db,
            user_id=patient.id,
            title="Appointment Approved",
            message=(
                f"Dr. {doctor.full_name} approved your appointment on "
                f"{appointment.appointment_date.isoformat()} at {appointment.start_time.strftime('%H:%M')}."
            ),
            notification_type="APPOINTMENT_APPROVED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)

    if patient:
        email_service.send_appointment_approved_to_patient(
            patient_email=patient.email,
            patient_name=patient.full_name,
            doctor_name=doctor.full_name,
            appt_date=appointment.appointment_date,
            appt_time=appointment.start_time,
            consultation_type=appointment.consultation_type.value,
            meeting_link=appointment.meeting_link,
        )

    return appointment


def reject_appointment(
    db: Session, doctor: User, appointment_id: int, rejection_reason: Optional[str]
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only reject your own appointments.")

    validate_status_transition(appointment.status, AppointmentStatus.REJECTED)

    if appointment.availability_slot_id:
        slot = _lock_slot_query(db, appointment.availability_slot_id)
        if slot and slot.status in (SlotStatus.REQUESTED, SlotStatus.BOOKED):
            slot.status = SlotStatus.AVAILABLE

    appointment.status = AppointmentStatus.REJECTED
    appointment.rejection_reason = rejection_reason

    patient = db.query(User).filter(User.id == appointment.patient_id).first()
    if patient:
        reason_suffix = f" Reason: {rejection_reason}" if rejection_reason else ""
        create_notification(
            db=db,
            user_id=patient.id,
            title="Appointment Declined",
            message=(
                f"Dr. {doctor.full_name} declined your appointment on "
                f"{appointment.appointment_date.isoformat()}.{reason_suffix}"
            ),
            notification_type="APPOINTMENT_REJECTED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)

    if patient:
        email_service.send_appointment_rejected_to_patient(
            patient_email=patient.email,
            patient_name=patient.full_name,
            doctor_name=doctor.full_name,
            appt_date=appointment.appointment_date,
            appt_time=appointment.start_time,
            reason=rejection_reason,
        )

    return appointment


def cancel_appointment(
    db: Session, actor: User, appointment_id: int, reason: Optional[str]
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if actor.id not in (appointment.patient_id, appointment.doctor_id):
        raise ForbiddenException("You are not a participant of this appointment.")

    validate_status_transition(appointment.status, AppointmentStatus.CANCELLED)

    if appointment.availability_slot_id:
        slot = _lock_slot_query(db, appointment.availability_slot_id)
        if slot and slot.status in (SlotStatus.REQUESTED, SlotStatus.BOOKED):
            slot.status = SlotStatus.AVAILABLE

    appointment.status = AppointmentStatus.CANCELLED
    if reason:
        appointment.rejection_reason = reason

    other_user_id = (
        appointment.doctor_id
        if actor.id == appointment.patient_id
        else appointment.patient_id
    )
    other_user = db.query(User).filter(User.id == other_user_id).first()
    if other_user:
        create_notification(
            db=db,
            user_id=other_user.id,
            title="Appointment Cancelled",
            message=(
                f"{actor.full_name} cancelled the appointment on "
                f"{appointment.appointment_date.isoformat()} at {appointment.start_time.strftime('%H:%M')}."
            ),
            notification_type="APPOINTMENT_CANCELLED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)

    if other_user:
        email_service.send_appointment_cancelled(
            to_email=other_user.email,
            recipient_name=other_user.full_name,
            cancelled_by_name=actor.full_name,
            appt_date=appointment.appointment_date,
            appt_time=appointment.start_time,
            reason=reason,
            cta_path=(
                "/doctor/appointments"
                if other_user.role == UserRole.DOCTOR
                else "/patient/appointments"
            ),
        )

    return appointment


def reschedule_appointment(
    db: Session,
    actor: User,
    appointment_id: int,
    new_slot_id: Optional[int],
    requested_date: Optional[date],
    requested_time,
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if actor.id not in (appointment.patient_id, appointment.doctor_id):
        raise ForbiddenException("You are not a participant of this appointment.")

    if new_slot_id is not None:
        new_slot = _lock_slot_query(db, new_slot_id)
        if not new_slot or new_slot.doctor_id != appointment.doctor_id:
            raise NotFoundException("New availability slot not found for this doctor.")
        if new_slot.date < date.today():
            raise BadRequestException("Cannot reschedule to a past date.")
        if new_slot.status != SlotStatus.AVAILABLE:
            raise ConflictException("Selected new slot is not available.")

        validate_status_transition(appointment.status, AppointmentStatus.RESCHEDULED)

        # Release old slot
        if appointment.availability_slot_id:
            old_slot = _lock_slot_query(db, appointment.availability_slot_id)
            if old_slot and old_slot.status in (SlotStatus.REQUESTED, SlotStatus.BOOKED):
                old_slot.status = SlotStatus.AVAILABLE

        new_slot.status = (
            SlotStatus.BOOKED
            if actor.role == UserRole.DOCTOR
            else SlotStatus.REQUESTED
        )
        appointment.availability_slot_id = new_slot.id
        appointment.appointment_date = new_slot.date
        appointment.start_time = new_slot.start_time
        appointment.end_time = new_slot.end_time
        appointment.reschedule_requested_date = new_slot.date
        appointment.reschedule_requested_time = new_slot.start_time
        appointment.status = (
            AppointmentStatus.RESCHEDULED
            if actor.role == UserRole.DOCTOR
            else AppointmentStatus.RESCHEDULE_REQUESTED
        )
    else:
        if requested_date is None or requested_time is None:
            raise BadRequestException(
                "Provide either new_slot_id or both reschedule_requested_date and reschedule_requested_time."
            )
        if requested_date < date.today():
            raise BadRequestException("Cannot reschedule to a past date.")

        target_status = (
            AppointmentStatus.RESCHEDULED
            if actor.role == UserRole.DOCTOR
            else AppointmentStatus.RESCHEDULE_REQUESTED
        )
        validate_status_transition(appointment.status, target_status)
        appointment.reschedule_requested_date = requested_date
        appointment.reschedule_requested_time = requested_time
        if actor.role == UserRole.DOCTOR:
            appointment.appointment_date = requested_date
            appointment.start_time = requested_time
        appointment.status = target_status

    patient = db.query(User).filter(User.id == appointment.patient_id).first()
    doctor = db.query(User).filter(User.id == appointment.doctor_id).first()
    status_label = appointment.status.value

    if patient and doctor:
        other = doctor if actor.id == patient.id else patient
        create_notification(
            db=db,
            user_id=other.id,
            title="Appointment Reschedule Update",
            message=(
                f"{actor.full_name} updated appointment #{appointment.id} status to {status_label}."
            ),
            notification_type="APPOINTMENT_RESCHEDULED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)

    if patient and doctor:
        target_date = appointment.reschedule_requested_date or appointment.appointment_date
        target_time = appointment.reschedule_requested_time or appointment.start_time
        email_service.send_appointment_rescheduled(
            to_email=patient.email,
            recipient_name=patient.full_name,
            other_party_name=f"Dr. {doctor.full_name}",
            appt_date=target_date,
            appt_time=target_time,
            status_label=status_label,
            cta_path="/patient/appointments",
        )
        email_service.send_appointment_rescheduled(
            to_email=doctor.email,
            recipient_name=f"Dr. {doctor.full_name}",
            other_party_name=patient.full_name,
            appt_date=target_date,
            appt_time=target_time,
            status_label=status_label,
            cta_path="/doctor/appointments",
        )

    return appointment


def start_appointment(db: Session, doctor: User, appointment_id: int) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only start your own appointments.")

    validate_status_transition(appointment.status, AppointmentStatus.IN_PROGRESS)
    appointment.status = AppointmentStatus.IN_PROGRESS
    appointment.started_at = datetime.now(timezone.utc)
    if (
        appointment.consultation_type == ConsultationType.VIRTUAL
        and not appointment.meeting_link
    ):
        appointment.meeting_link = generate_meeting_link(appointment.id)

    record_audit_log(
        db,
        actor_id=doctor.id,
        action="CONSULTATION_STARTED",
        entity_type="appointment",
        entity_id=appointment.id,
    )

    patient = db.query(User).filter(User.id == appointment.patient_id).first()
    if patient:
        create_notification(
            db=db,
            user_id=patient.id,
            title="Consultation Started",
            message=(
                f"Dr. {doctor.full_name} has started your consultation (#{appointment.id})."
            ),
            notification_type="CONSULTATION_STARTED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)
    return appointment


def update_meeting_link(
    db: Session, doctor: User, appointment_id: int, meeting_link: str
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only update your own appointment meeting links.")
    if appointment.status in (
        AppointmentStatus.CANCELLED,
        AppointmentStatus.REJECTED,
        AppointmentStatus.COMPLETED,
    ):
        raise ConflictException(
            "Cannot update meeting link for a closed appointment."
        )

    appointment.meeting_link = meeting_link.strip()
    record_audit_log(
        db,
        actor_id=doctor.id,
        action="MEETING_LINK_UPDATED",
        entity_type="appointment",
        entity_id=appointment.id,
    )
    db.commit()
    db.refresh(appointment)
    return appointment


def update_consultation_notes(
    db: Session,
    doctor: User,
    appointment_id: int,
    consultation_notes: Optional[str] = None,
    clinical_assessment: Optional[str] = None,
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only update notes on your own appointments.")

    if consultation_notes is not None:
        appointment.consultation_notes = consultation_notes.strip() or None
    if clinical_assessment is not None:
        appointment.clinical_assessment = clinical_assessment.strip() or None

    record_audit_log(
        db,
        actor_id=doctor.id,
        action="CONSULTATION_NOTES_UPDATED",
        entity_type="appointment",
        entity_id=appointment.id,
    )
    db.commit()
    db.refresh(appointment)
    return appointment


def complete_appointment(
    db: Session,
    doctor: User,
    appointment_id: int,
    consultation_notes: Optional[str] = None,
    clinical_assessment: Optional[str] = None,
) -> Appointment:
    appointment = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appointment:
        raise NotFoundException("Appointment not found.")
    if appointment.doctor_id != doctor.id:
        raise ForbiddenException("You can only complete your own appointments.")

    validate_status_transition(appointment.status, AppointmentStatus.COMPLETED)
    appointment.status = AppointmentStatus.COMPLETED
    appointment.completed_at = datetime.now(timezone.utc)
    if consultation_notes is not None:
        appointment.consultation_notes = consultation_notes.strip() or None
    if clinical_assessment is not None:
        appointment.clinical_assessment = clinical_assessment.strip() or None

    record_audit_log(
        db,
        actor_id=doctor.id,
        action="CONSULTATION_COMPLETED",
        entity_type="appointment",
        entity_id=appointment.id,
    )

    patient = db.query(User).filter(User.id == appointment.patient_id).first()
    if patient:
        create_notification(
            db=db,
            user_id=patient.id,
            title="Appointment Completed",
            message=f"Your appointment with Dr. {doctor.full_name} has been marked as completed.",
            notification_type="APPOINTMENT_COMPLETED",
            related_entity_id=appointment.id,
            related_entity_type="appointment",
        )

    db.commit()
    db.refresh(appointment)
    return appointment
