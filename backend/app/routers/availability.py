from datetime import date, datetime
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import require_doctor
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.database.session import get_db
from app.models.availability import AvailabilitySlot, SlotStatus
from app.models.user import User, UserRole
from app.schemas.availability import (
    AvailabilitySlotCreate,
    AvailabilitySlotResponse,
    AvailabilitySlotUpdate,
    DoctorAvailabilityConfigResponse,
    DoctorAvailabilityConfigUpdate,
    GenerateSlotsRequest,
    GenerateSlotsResponse,
)
from app.schemas.common import MessageResponse
from app.services.availability_service import (
    generate_slots_from_config,
    get_or_init_availability_config,
    save_availability_config,
)

router = APIRouter(tags=["Doctor Availability"])


def _check_overlap(
    db: Session,
    doctor_id: int,
    slot_date: date,
    start_time,
    end_time,
    exclude_slot_id: Optional[int] = None,
) -> None:
    query = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.doctor_id == doctor_id,
        AvailabilitySlot.date == slot_date,
        AvailabilitySlot.start_time < end_time,
        AvailabilitySlot.end_time > start_time,
    )
    if exclude_slot_id is not None:
        query = query.filter(AvailabilitySlot.id != exclude_slot_id)
    if query.first():
        raise ConflictException(
            "This availability slot overlaps with an existing slot on the same date."
        )


@router.post(
    "/doctors/me/availability",
    response_model=AvailabilitySlotResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new availability slot for the authenticated doctor",
)
def create_availability_slot(
    payload: AvailabilitySlotCreate,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AvailabilitySlotResponse:
    today = date.today()
    if payload.date < today:
        raise BadRequestException("Cannot create availability slots in the past.")
    if payload.date == today and payload.start_time <= datetime.now().time():
        raise BadRequestException("Cannot create a slot whose start time has already passed.")

    _check_overlap(
        db,
        doctor_id=current_user.id,
        slot_date=payload.date,
        start_time=payload.start_time,
        end_time=payload.end_time,
    )

    slot = AvailabilitySlot(
        doctor_id=current_user.id,
        date=payload.date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        slot_duration=payload.slot_duration,
        status=SlotStatus.AVAILABLE,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return AvailabilitySlotResponse.model_validate(slot)


@router.get(
    "/doctors/me/availability",
    response_model=List[AvailabilitySlotResponse],
    summary="List availability slots for the authenticated doctor",
)
def get_my_availability(
    slot_date: Optional[date] = Query(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[AvailabilitySlotResponse]:
    query = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.doctor_id == current_user.id
    )
    if slot_date is not None:
        query = query.filter(AvailabilitySlot.date == slot_date)
    slots = query.order_by(
        AvailabilitySlot.date.asc(), AvailabilitySlot.start_time.asc()
    ).all()
    return [AvailabilitySlotResponse.model_validate(s) for s in slots]


@router.get(
    "/doctors/me/availability/config",
    response_model=DoctorAvailabilityConfigResponse,
    summary="Get recurring weekly availability, date overrides, breaks, and leave dates",
)
def get_my_availability_config(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorAvailabilityConfigResponse:
    return get_or_init_availability_config(db, current_user.id)


@router.put(
    "/doctors/me/availability/config",
    response_model=DoctorAvailabilityConfigResponse,
    summary="Save recurring weekly availability, date overrides, breaks, and leave dates",
)
def update_my_availability_config(
    payload: DoctorAvailabilityConfigUpdate,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorAvailabilityConfigResponse:
    return save_availability_config(db, current_user.id, payload)


@router.post(
    "/doctors/me/availability/generate-slots",
    response_model=GenerateSlotsResponse,
    summary="Generate bookable availability slots from the doctor's weekly schedule and overrides",
)
def generate_my_availability_slots(
    payload: Optional[GenerateSlotsRequest] = Body(default=None),
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> GenerateSlotsResponse:
    req = payload or GenerateSlotsRequest()
    return generate_slots_from_config(
        db,
        doctor_id=current_user.id,
        start_date=req.start_date,
        days=req.days,
    )


@router.put(
    "/doctors/me/availability/{slot_id}",
    response_model=AvailabilitySlotResponse,
    summary="Update an availability slot",
)
def update_availability_slot(
    slot_id: int,
    payload: AvailabilitySlotUpdate,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> AvailabilitySlotResponse:
    slot = db.query(AvailabilitySlot).filter(AvailabilitySlot.id == slot_id).first()
    if not slot:
        raise NotFoundException("Availability slot not found.")
    if slot.doctor_id != current_user.id:
        raise ForbiddenException("You can only modify your own availability slots.")
    if slot.status in (SlotStatus.BOOKED, SlotStatus.REQUESTED):
        raise ConflictException(
            "Cannot modify a slot that is currently requested or booked."
        )

    new_date = payload.date if payload.date is not None else slot.date
    new_start = payload.start_time if payload.start_time is not None else slot.start_time
    new_end = payload.end_time if payload.end_time is not None else slot.end_time

    if new_date < date.today():
        raise BadRequestException("Slot date cannot be in the past.")
    if new_end <= new_start:
        raise BadRequestException("end_time must be after start_time.")

    _check_overlap(
        db,
        doctor_id=current_user.id,
        slot_date=new_date,
        start_time=new_start,
        end_time=new_end,
        exclude_slot_id=slot.id,
    )

    slot.date = new_date
    slot.start_time = new_start
    slot.end_time = new_end
    if payload.slot_duration is not None:
        slot.slot_duration = payload.slot_duration
    if payload.status is not None:
        slot.status = payload.status

    db.commit()
    db.refresh(slot)
    return AvailabilitySlotResponse.model_validate(slot)


@router.delete(
    "/doctors/me/availability/{slot_id}",
    response_model=MessageResponse,
    summary="Delete an availability slot",
)
def delete_availability_slot(
    slot_id: int,
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> MessageResponse:
    slot = db.query(AvailabilitySlot).filter(AvailabilitySlot.id == slot_id).first()
    if not slot:
        raise NotFoundException("Availability slot not found.")
    if slot.doctor_id != current_user.id:
        raise ForbiddenException("You can only delete your own availability slots.")
    if slot.status in (SlotStatus.BOOKED, SlotStatus.REQUESTED):
        raise ConflictException(
            "Cannot delete a slot that is currently requested or booked."
        )

    db.delete(slot)
    db.commit()
    return MessageResponse(success=True, message="Availability slot deleted.")


@router.get(
    "/doctors/{doctor_id}/available-slots",
    response_model=List[AvailabilitySlotResponse],
    summary="Get available slots for a specific doctor",
)
def get_doctor_available_slots(
    doctor_id: int,
    slot_date: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[AvailabilitySlotResponse]:
    doctor = (
        db.query(User)
        .filter(
            User.id == doctor_id,
            User.role == UserRole.DOCTOR,
            User.is_active.is_(True),
        )
        .first()
    )
    if not doctor:
        raise NotFoundException("Doctor not found.")

    query = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.doctor_id == doctor_id,
        AvailabilitySlot.status == SlotStatus.AVAILABLE,
        AvailabilitySlot.date >= date.today(),
    )
    if slot_date is not None:
        query = query.filter(AvailabilitySlot.date == slot_date)

    slots = query.order_by(
        AvailabilitySlot.date.asc(), AvailabilitySlot.start_time.asc()
    ).all()
    return [AvailabilitySlotResponse.model_validate(s) for s in slots]
