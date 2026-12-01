from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.availability import AvailabilitySlot, DoctorAvailabilityConfig, SlotStatus
from app.schemas.availability import (
    DateOverrideSchema,
    DayAvailabilitySchema,
    DayOfWeek,
    DoctorAvailabilityConfigResponse,
    DoctorAvailabilityConfigUpdate,
    GenerateSlotsResponse,
    AvailabilitySlotResponse,
    TimeIntervalSchema,
    UnavailableDateSchema,
)

DAY_NAMES: List[DayOfWeek] = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
]


def default_weekly_schedule() -> List[Dict]:
    default_work = [
        {"id": "default_work_1", "start_time": "09:00", "end_time": "17:00"}
    ]
    default_break = [
        {"id": "default_break_1", "start_time": "13:00", "end_time": "14:00"}
    ]
    return [
        {
            "day": day,
            "enabled": day in ("monday", "tuesday", "wednesday", "thursday", "friday"),
            "working_intervals": list(default_work)
            if day in ("monday", "tuesday", "wednesday", "thursday", "friday")
            else [],
            "breaks": list(default_break)
            if day in ("monday", "tuesday", "wednesday", "thursday", "friday")
            else [],
        }
        for day in DAY_NAMES
    ]


def get_or_init_availability_config(
    db: Session, doctor_id: int
) -> DoctorAvailabilityConfigResponse:
    cfg = (
        db.query(DoctorAvailabilityConfig)
        .filter(DoctorAvailabilityConfig.doctor_id == doctor_id)
        .first()
    )
    if not cfg:
        return DoctorAvailabilityConfigResponse(
            doctor_id=doctor_id,
            timezone="UTC",
            slot_duration_minutes=30,
            weekly_schedule=[
                DayAvailabilitySchema.model_validate(item)
                for item in default_weekly_schedule()
            ],
            date_overrides=[],
            unavailable_dates=[],
            updated_at=datetime.now(timezone.utc),
        )
    return DoctorAvailabilityConfigResponse(
        doctor_id=cfg.doctor_id,
        timezone=cfg.timezone,
        slot_duration_minutes=cfg.slot_duration_minutes,
        weekly_schedule=[
            DayAvailabilitySchema.model_validate(item)
            for item in (cfg.weekly_schedule or default_weekly_schedule())
        ],
        date_overrides=[
            DateOverrideSchema.model_validate(item)
            for item in (cfg.date_overrides or [])
        ],
        unavailable_dates=[
            UnavailableDateSchema.model_validate(item)
            for item in (cfg.unavailable_dates or [])
        ],
        updated_at=cfg.updated_at,
    )


def save_availability_config(
    db: Session,
    doctor_id: int,
    payload: DoctorAvailabilityConfigUpdate,
) -> DoctorAvailabilityConfigResponse:
    cfg = (
        db.query(DoctorAvailabilityConfig)
        .filter(DoctorAvailabilityConfig.doctor_id == doctor_id)
        .first()
    )
    weekly_data = [item.model_dump(mode="json") for item in payload.weekly_schedule]
    overrides_data = [item.model_dump(mode="json") for item in payload.date_overrides]
    unavailable_data = [
        item.model_dump(mode="json") for item in payload.unavailable_dates
    ]

    if not cfg:
        cfg = DoctorAvailabilityConfig(
            doctor_id=doctor_id,
            timezone=payload.timezone.strip(),
            slot_duration_minutes=payload.slot_duration_minutes,
            weekly_schedule=weekly_data,
            date_overrides=overrides_data,
            unavailable_dates=unavailable_data,
        )
        db.add(cfg)
    else:
        cfg.timezone = payload.timezone.strip()
        cfg.slot_duration_minutes = payload.slot_duration_minutes
        cfg.weekly_schedule = weekly_data
        cfg.date_overrides = overrides_data
        cfg.unavailable_dates = unavailable_data

    db.commit()
    db.refresh(cfg)
    return get_or_init_availability_config(db, doctor_id)


def _to_minutes(hhmm: str) -> int:
    hours, mins = map(int, hhmm.split(":"))
    return hours * 60 + mins


def _to_time(minutes: int) -> time:
    return time(hour=minutes // 60, minute=minutes % 60)


def _subtract_breaks(
    work_intervals: List[TimeIntervalSchema],
    breaks: List[TimeIntervalSchema],
) -> List[Tuple[int, int]]:
    segments = [
        (_to_minutes(item.start_time), _to_minutes(item.end_time))
        for item in work_intervals
    ]
    break_ranges = [
        (_to_minutes(b.start_time), _to_minutes(b.end_time)) for b in breaks
    ]

    for b_start, b_end in break_ranges:
        next_segments: List[Tuple[int, int]] = []
        for s_start, s_end in segments:
            if b_end <= s_start or b_start >= s_end:
                next_segments.append((s_start, s_end))
                continue
            if b_start > s_start:
                next_segments.append((s_start, b_start))
            if b_end < s_end:
                next_segments.append((b_end, s_end))
        segments = next_segments

    return sorted(segments)


def generate_slots_from_config(
    db: Session,
    *,
    doctor_id: int,
    start_date: Optional[date] = None,
    days: int = 14,
) -> GenerateSlotsResponse:
    cfg = get_or_init_availability_config(db, doctor_id)
    begin = max(start_date or date.today(), date.today())
    end = begin + timedelta(days=days - 1)
    duration = cfg.slot_duration_minutes

    unavailable_set = {item.date for item in cfg.unavailable_dates}
    overrides_by_date = {item.date: item for item in cfg.date_overrides}
    weekly_by_day = {item.day: item for item in cfg.weekly_schedule}

    existing_slots = (
        db.query(AvailabilitySlot)
        .filter(
            AvailabilitySlot.doctor_id == doctor_id,
            AvailabilitySlot.date >= begin,
            AvailabilitySlot.date <= end,
        )
        .all()
    )
    existing_by_date: Dict[date, List[AvailabilitySlot]] = {}
    for slot in existing_slots:
        existing_by_date.setdefault(slot.date, []).append(slot)

    now_time = datetime.now().time()
    today = date.today()
    created: List[AvailabilitySlot] = []
    skipped_count = 0

    for offset in range(days):
        cur_date = begin + timedelta(days=offset)
        if cur_date in unavailable_set:
            continue

        override = overrides_by_date.get(cur_date)
        if override:
            working_intervals = override.working_intervals
            breaks = override.breaks
        else:
            day_key = DAY_NAMES[cur_date.weekday()]
            day_cfg = weekly_by_day.get(day_key)
            if not day_cfg or not day_cfg.enabled:
                continue
            working_intervals = day_cfg.working_intervals
            breaks = day_cfg.breaks

        open_ranges = _subtract_breaks(working_intervals, breaks)
        day_existing = existing_by_date.get(cur_date, [])

        for seg_start, seg_end in open_ranges:
            cursor = seg_start
            while cursor + duration <= seg_end:
                slot_start = _to_time(cursor)
                slot_end = _to_time(cursor + duration)
                cursor += duration

                if cur_date == today and slot_start <= now_time:
                    skipped_count += 1
                    continue

                overlaps = any(
                    ex.start_time < slot_end and ex.end_time > slot_start
                    for ex in day_existing
                )
                if overlaps:
                    skipped_count += 1
                    continue

                new_slot = AvailabilitySlot(
                    doctor_id=doctor_id,
                    date=cur_date,
                    start_time=slot_start,
                    end_time=slot_end,
                    slot_duration=duration,
                    status=SlotStatus.AVAILABLE,
                )
                db.add(new_slot)
                day_existing.append(new_slot)
                created.append(new_slot)

    db.commit()
    for s in created:
        db.refresh(s)

    return GenerateSlotsResponse(
        created_count=len(created),
        skipped_count=skipped_count,
        slots=[AvailabilitySlotResponse.model_validate(s) for s in created],
    )
