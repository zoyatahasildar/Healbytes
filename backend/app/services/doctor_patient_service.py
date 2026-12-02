from datetime import date, datetime, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ForbiddenException, NotFoundException
from app.models.appointment import Appointment, AppointmentStatus
from app.models.medical_record import MedicalRecord
from app.models.patient_profile import PatientProfile
from app.models.prescription import Prescription
from app.models.user import User, UserRole
from app.schemas.file import MedicalRecordResponse
from app.schemas.patient import (
    DoctorPatientAppointmentItem,
    DoctorPatientClinicalNoteItem,
    DoctorPatientPrescriptionItem,
    DoctorPatientRecordResponse,
    PaginatedDoctorPatientsResponse,
)


def _compute_age(dob: Optional[date]) -> Optional[int]:
    if not dob:
        return None
    today = date.today()
    years = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    return max(0, years)


def ensure_doctor_patient_relationship(
    db: Session, doctor_id: int, patient_id: int
) -> User:
    patient = (
        db.query(User)
        .options(joinedload(User.patient_profile))
        .filter(User.id == patient_id, User.role == UserRole.PATIENT)
        .first()
    )
    if not patient:
        raise NotFoundException("Patient not found.")

    has_care = (
        db.query(Appointment.id)
        .filter(
            Appointment.doctor_id == doctor_id,
            Appointment.patient_id == patient_id,
        )
        .first()
    )
    if not has_care:
        raise ForbiddenException(
            "No authorized appointment or care relationship exists with this patient."
        )
    return patient


def build_doctor_patient_record(
    *,
    patient: User,
    doctor_name: str,
    appointments: List[Appointment],
    prescriptions: List[Prescription],
    medical_records: List[MedicalRecord],
) -> DoctorPatientRecordResponse:
    profile: Optional[PatientProfile] = patient.patient_profile
    sorted_appts = sorted(
        appointments,
        key=lambda a: (a.appointment_date, a.start_time),
        reverse=True,
    )
    active_statuses = {
        AppointmentStatus.PENDING,
        AppointmentStatus.APPROVED,
        AppointmentStatus.IN_PROGRESS,
        AppointmentStatus.RESCHEDULE_REQUESTED,
        AppointmentStatus.RESCHEDULED,
    }
    upcoming = sorted(
        (
            a
            for a in appointments
            if a.status in active_statuses and a.appointment_date >= date.today()
        ),
        key=lambda a: (a.appointment_date, a.start_time),
    )
    completed = [a for a in sorted_appts if a.status == AppointmentStatus.COMPLETED]
    has_follow_up = any(
        a.status in (AppointmentStatus.RESCHEDULE_REQUESTED, AppointmentStatus.RESCHEDULED)
        for a in upcoming
    )
    if upcoming:
        status_label = "follow_up" if has_follow_up else "active"
    elif completed:
        status_label = "active"
    else:
        status_label = "inactive"

    last_visit_at: Optional[datetime] = None
    if completed:
        latest_c = completed[0]
        last_visit_at = latest_c.completed_at or latest_c.updated_at

    next_appointment_at: Optional[str] = None
    if upcoming:
        nxt = upcoming[0]
        next_appointment_at = f"{nxt.appointment_date.isoformat()}T{nxt.start_time.strftime('%H:%M:%S')}"

    appt_items = [
        DoctorPatientAppointmentItem(
            id=a.id,
            scheduled_at=f"{a.appointment_date.isoformat()}T{a.start_time.strftime('%H:%M:%S')}",
            appointment_date=a.appointment_date,
            start_time=a.start_time.strftime("%H:%M"),
            end_time=a.end_time.strftime("%H:%M"),
            consultation_type=a.consultation_type.value,
            status=a.status.value,
            reason_for_visit=a.reason_for_visit,
            clinical_assessment=a.clinical_assessment,
            consultation_notes=a.consultation_notes,
        )
        for a in sorted_appts
    ]

    rx_items: List[DoctorPatientPrescriptionItem] = []
    for rx in sorted(prescriptions, key=lambda p: p.created_at, reverse=True):
        meds = rx.medicines or []
        first_med = meds[0] if meds else {}
        med_name = first_med.get("name") or rx.diagnosis
        dosage = first_med.get("dosage") or (rx.dosage_instructions or "As directed")
        rx_items.append(
            DoctorPatientPrescriptionItem(
                id=rx.id,
                prescription_code=rx.prescription_code or f"RX-{rx.id:06d}",
                status=rx.status,
                diagnosis=rx.diagnosis,
                medication_summary=med_name,
                dosage=dosage,
                prescribed_at=rx.issued_at or rx.created_at,
            )
        )

    notes_items: List[DoctorPatientClinicalNoteItem] = []
    for a in sorted_appts:
        text_parts = [p for p in (a.clinical_assessment, a.consultation_notes) if p]
        if text_parts:
            notes_items.append(
                DoctorPatientClinicalNoteItem(
                    id=a.id,
                    recorded_at=a.completed_at or a.updated_at,
                    author_name=f"Dr. {doctor_name}",
                    summary=" — ".join(text_parts),
                )
            )

    record_items = [
        MedicalRecordResponse.model_validate(r)
        for r in sorted(medical_records, key=lambda m: m.created_at, reverse=True)
    ]

    return DoctorPatientRecordResponse(
        id=patient.id,
        user_id=patient.id,
        patient_code=f"PT-{patient.id:06d}",
        full_name=patient.full_name,
        email=patient.email,
        phone=patient.phone,
        date_of_birth=profile.date_of_birth if profile else None,
        age=_compute_age(profile.date_of_birth if profile else None),
        gender=profile.gender if profile else None,
        blood_group=profile.blood_group if profile else None,
        address=profile.address if profile else None,
        emergency_contact=profile.emergency_contact if profile else None,
        medical_notes=profile.medical_notes if profile else None,
        status=status_label,
        last_visit_at=last_visit_at,
        next_appointment_at=next_appointment_at,
        total_visits=len(completed),
        medical_records_count=len(record_items),
        prescriptions_count=len(rx_items),
        appointment_history=appt_items,
        prescriptions=rx_items,
        clinical_notes=notes_items,
        medical_records=record_items,
    )


def list_doctor_patients(
    db: Session,
    *,
    doctor: User,
    search: Optional[str] = None,
    filter_by: Optional[str] = None,
    sort_by: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> PaginatedDoctorPatientsResponse:
    doctor_appts = (
        db.query(Appointment)
        .filter(Appointment.doctor_id == doctor.id)
        .order_by(Appointment.appointment_date.desc(), Appointment.start_time.desc())
        .all()
    )
    patient_ids = list({a.patient_id for a in doctor_appts})
    if not patient_ids:
        return PaginatedDoctorPatientsResponse(
            items=[], total=0, page=page, page_size=page_size
        )

    patients = (
        db.query(User)
        .options(joinedload(User.patient_profile))
        .filter(User.id.in_(patient_ids), User.role == UserRole.PATIENT)
        .all()
    )
    prescriptions = (
        db.query(Prescription)
        .filter(
            Prescription.doctor_id == doctor.id,
            Prescription.patient_id.in_(patient_ids),
        )
        .all()
    )
    medical_records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id.in_(patient_ids))
        .all()
    )

    appts_by_pt: Dict[int, List[Appointment]] = {}
    for a in doctor_appts:
        appts_by_pt.setdefault(a.patient_id, []).append(a)

    rx_by_pt: Dict[int, List[Prescription]] = {}
    for rx in prescriptions:
        rx_by_pt.setdefault(rx.patient_id, []).append(rx)

    rec_by_pt: Dict[int, List[MedicalRecord]] = {}
    for mr in medical_records:
        rec_by_pt.setdefault(mr.patient_id, []).append(mr)

    records: List[DoctorPatientRecordResponse] = [
        build_doctor_patient_record(
            patient=pt,
            doctor_name=doctor.full_name,
            appointments=appts_by_pt.get(pt.id, []),
            prescriptions=rx_by_pt.get(pt.id, []),
            medical_records=rec_by_pt.get(pt.id, []),
        )
        for pt in patients
    ]

    if search and search.strip():
        q = search.strip().lower()
        records = [
            r
            for r in records
            if q in r.full_name.lower()
            or q in r.patient_code.lower()
            or (r.email and q in r.email.lower())
            or (r.phone and q in r.phone.lower())
        ]

    if filter_by == "active":
        records = [r for r in records if r.status == "active"]
    elif filter_by == "follow_up":
        records = [r for r in records if r.status == "follow_up"]
    elif filter_by == "with_records":
        records = [r for r in records if r.medical_records_count > 0]
    elif filter_by == "with_upcoming":
        records = [r for r in records if r.next_appointment_at is not None]

    if sort_by == "name_desc":
        records.sort(key=lambda r: r.full_name.lower(), reverse=True)
    elif sort_by == "recent_visit_desc":
        min_dt = datetime.min.replace(tzinfo=timezone.utc)
        records.sort(key=lambda r: r.last_visit_at or min_dt, reverse=True)
    elif sort_by == "next_appointment_asc":
        records.sort(key=lambda r: r.next_appointment_at or "9999-12-31")
    else:
        records.sort(key=lambda r: r.full_name.lower())

    total = len(records)
    start = (page - 1) * page_size
    end = start + page_size
    return PaginatedDoctorPatientsResponse(
        items=records[start:end],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_doctor_patient_detail(
    db: Session, doctor: User, patient_id: int
) -> DoctorPatientRecordResponse:
    patient = ensure_doctor_patient_relationship(db, doctor.id, patient_id)
    appointments = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor.id,
            Appointment.patient_id == patient_id,
        )
        .all()
    )
    prescriptions = (
        db.query(Prescription)
        .filter(
            Prescription.doctor_id == doctor.id,
            Prescription.patient_id == patient_id,
        )
        .all()
    )
    medical_records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == patient_id)
        .all()
    )
    return build_doctor_patient_record(
        patient=patient,
        doctor_name=doctor.full_name,
        appointments=appointments,
        prescriptions=prescriptions,
        medical_records=medical_records,
    )
