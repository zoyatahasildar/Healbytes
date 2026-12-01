from typing import List, Optional

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import get_current_user, require_doctor, require_patient
from app.core.exceptions import ForbiddenException, NotFoundException
from app.database.session import get_db
from app.models.appointment import Appointment, AppointmentStatus, ConsultationType
from app.models.user import User
from app.schemas.appointment import (
    AppointmentApproveRequest,
    AppointmentCancelRequest,
    AppointmentCompleteRequest,
    AppointmentCreateRequest,
    AppointmentMeetingLinkRequest,
    AppointmentNotesRequest,
    AppointmentParticipant,
    AppointmentRejectRequest,
    AppointmentRescheduleRequest,
    AppointmentResponse,
)
from app.services import appointment_service

router = APIRouter(tags=["Appointments"])


def _serialize_appointment(appt: Appointment) -> AppointmentResponse:
    res = AppointmentResponse.model_validate(appt)
    if appt.patient:
        res.patient = AppointmentParticipant(
            id=appt.patient.id,
            full_name=appt.patient.full_name,
            email=appt.patient.email,
            phone=appt.patient.phone,
        )
    if appt.doctor:
        res.doctor = AppointmentParticipant(
            id=appt.doctor.id,
            full_name=appt.doctor.full_name,
            email=appt.doctor.email,
            phone=appt.doctor.phone,
        )
    return res


@router.post(
    "/appointments",
    response_model=AppointmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Patient requests a new appointment",
)
def create_appointment(
    payload: AppointmentCreateRequest,
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.request_appointment(
        db=db,
        patient=current_user,
        doctor_id=payload.doctor_id,
        slot_id=payload.availability_slot_id,
        consultation_type=payload.consultation_type,
        reason_for_visit=payload.reason_for_visit,
    )
    return _serialize_appointment(appt)


@router.get(
    "/appointments/my",
    response_model=List[AppointmentResponse],
    summary="List appointments for the authenticated patient",
)
def get_my_patient_appointments(
    status_filter: Optional[AppointmentStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    query = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(Appointment.patient_id == current_user.id)
    )
    if status_filter is not None:
        query = query.filter(Appointment.status == status_filter)
    appointments = query.order_by(
        Appointment.appointment_date.desc(), Appointment.start_time.desc()
    ).all()
    return [_serialize_appointment(a) for a in appointments]


@router.get(
    "/doctors/me/appointments",
    response_model=List[AppointmentResponse],
    summary="List appointments for the authenticated doctor",
)
def get_my_doctor_appointments(
    status_filter: Optional[AppointmentStatus] = Query(default=None, alias="status"),
    consultation_type: Optional[ConsultationType] = Query(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    query = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(Appointment.doctor_id == current_user.id)
    )
    if status_filter is not None:
        query = query.filter(Appointment.status == status_filter)
    if consultation_type is not None:
        query = query.filter(Appointment.consultation_type == consultation_type)
    appointments = query.order_by(
        Appointment.appointment_date.asc(), Appointment.start_time.asc()
    ).all()
    return [_serialize_appointment(a) for a in appointments]


@router.get(
    "/doctors/me/appointments/pending",
    response_model=List[AppointmentResponse],
    summary="List pending appointment requests for the authenticated doctor",
)
def get_my_pending_appointments(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    appointments = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(
            Appointment.doctor_id == current_user.id,
            Appointment.status == AppointmentStatus.PENDING,
        )
        .order_by(Appointment.appointment_date.asc(), Appointment.start_time.asc())
        .all()
    )
    return [_serialize_appointment(a) for a in appointments]


@router.get(
    "/appointments/{appointment_id}",
    response_model=AppointmentResponse,
    summary="Get appointment details (participants only)",
)
def get_appointment_detail(
    appointment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(Appointment.id == appointment_id)
        .first()
    )
    if not appt:
        raise NotFoundException("Appointment not found.")
    if current_user.id not in (appt.patient_id, appt.doctor_id):
        raise ForbiddenException("You are not authorized to view this appointment.")
    return _serialize_appointment(appt)


@router.post(
    "/appointments/{appointment_id}/approve",
    response_model=AppointmentResponse,
    summary="Doctor approves a pending appointment request",
)
def approve_appointment(
    appointment_id: int,
    payload: Optional[AppointmentApproveRequest] = Body(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.approve_appointment(
        db=db,
        doctor=current_user,
        appointment_id=appointment_id,
        meeting_link=payload.meeting_link if payload else None,
    )
    return _serialize_appointment(appt)


@router.post(
    "/appointments/{appointment_id}/reject",
    response_model=AppointmentResponse,
    summary="Doctor rejects a pending appointment request",
)
def reject_appointment(
    appointment_id: int,
    payload: AppointmentRejectRequest = AppointmentRejectRequest(),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.reject_appointment(
        db=db,
        doctor=current_user,
        appointment_id=appointment_id,
        rejection_reason=payload.rejection_reason,
    )
    return _serialize_appointment(appt)


@router.post(
    "/appointments/{appointment_id}/cancel",
    response_model=AppointmentResponse,
    summary="Cancel an appointment (patient or doctor participant)",
)
def cancel_appointment(
    appointment_id: int,
    payload: AppointmentCancelRequest = AppointmentCancelRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.cancel_appointment(
        db=db,
        actor=current_user,
        appointment_id=appointment_id,
        reason=payload.reason,
    )
    return _serialize_appointment(appt)


@router.post(
    "/appointments/{appointment_id}/reschedule",
    response_model=AppointmentResponse,
    summary="Reschedule an appointment (patient or doctor participant)",
)
def reschedule_appointment(
    appointment_id: int,
    payload: AppointmentRescheduleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.reschedule_appointment(
        db=db,
        actor=current_user,
        appointment_id=appointment_id,
        new_slot_id=payload.new_slot_id,
        requested_date=payload.reschedule_requested_date,
        requested_time=payload.reschedule_requested_time,
    )
    return _serialize_appointment(appt)


@router.post(
    "/appointments/{appointment_id}/start",
    response_model=AppointmentResponse,
    summary="Doctor starts an approved consultation",
)
def start_appointment(
    appointment_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.start_appointment(
        db=db, doctor=current_user, appointment_id=appointment_id
    )
    return _serialize_appointment(appt)


@router.patch(
    "/appointments/{appointment_id}/meeting-link",
    response_model=AppointmentResponse,
    summary="Doctor sets or updates the virtual meeting link for an appointment",
)
def update_appointment_meeting_link(
    appointment_id: int,
    payload: AppointmentMeetingLinkRequest,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.update_meeting_link(
        db=db,
        doctor=current_user,
        appointment_id=appointment_id,
        meeting_link=payload.meeting_link,
    )
    return _serialize_appointment(appt)


@router.patch(
    "/appointments/{appointment_id}/notes",
    response_model=AppointmentResponse,
    summary="Doctor saves consultation notes and clinical assessment",
)
def update_appointment_notes(
    appointment_id: int,
    payload: AppointmentNotesRequest,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.update_consultation_notes(
        db=db,
        doctor=current_user,
        appointment_id=appointment_id,
        consultation_notes=payload.consultation_notes,
        clinical_assessment=payload.clinical_assessment,
    )
    return _serialize_appointment(appt)


@router.get(
    "/doctors/me/consultations",
    response_model=List[AppointmentResponse],
    summary="List active, upcoming, and completed consultations for the authenticated doctor",
)
def get_my_consultations(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[AppointmentResponse]:
    appointments = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient), joinedload(Appointment.doctor))
        .filter(
            Appointment.doctor_id == current_user.id,
            Appointment.status.in_(
                [
                    AppointmentStatus.IN_PROGRESS,
                    AppointmentStatus.APPROVED,
                    AppointmentStatus.RESCHEDULED,
                    AppointmentStatus.COMPLETED,
                ]
            ),
        )
        .order_by(Appointment.appointment_date.desc(), Appointment.start_time.desc())
        .all()
    )
    return [_serialize_appointment(a) for a in appointments]


@router.post(
    "/appointments/{appointment_id}/complete",
    response_model=AppointmentResponse,
    summary="Doctor marks an appointment as completed",
)
def complete_appointment(
    appointment_id: int,
    payload: Optional[AppointmentCompleteRequest] = Body(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AppointmentResponse:
    appt = appointment_service.complete_appointment(
        db=db,
        doctor=current_user,
        appointment_id=appointment_id,
        consultation_notes=payload.consultation_notes if payload else None,
        clinical_assessment=payload.clinical_assessment if payload else None,
    )
    return _serialize_appointment(appt)
