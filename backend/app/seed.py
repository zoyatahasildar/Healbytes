"""Seed demo data for HealBytes development and frontend integration.

Run from backend/:
    python -m app.seed
"""
from datetime import date, time, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.models.appointment import Appointment, AppointmentStatus, ConsultationType
from app.models.availability import AvailabilitySlot, SlotStatus
from app.models.doctor_profile import DoctorProfile, VerificationStatus
from app.models.medical_record import MedicalRecord
from app.models.notification import Notification
from app.models.patient_profile import PatientProfile
from app.models.prescription import Prescription
from app.models.user import User, UserRole
from app.services.meeting_service import generate_meeting_link


DEMO_PASSWORD = "DemoUser123!"


def seed_database(db: Session) -> None:
    if db.query(User).first():
        print("Database already contains data. Skipping seed.")
        return

    demo_pw_hash = hash_password(DEMO_PASSWORD)

    # 1. Seed 3 Demo Doctors
    doctors_data = [
        {
            "full_name": "Aarav Sharma",
            "email": "dr.sharma@healbytes.demo",
            "phone": "+919800000101",
            "specialization": "Cardiology",
            "qualification": "MD, DM (Cardiology)",
            "experience_years": 12,
            "consultation_fee": Decimal("800.00"),
            "bio": "Senior interventional cardiologist focusing on preventive heart care.",
            "clinic_address": "101 HeartCare Plaza, Bengaluru",
            "consultation_modes": ["IN_PERSON", "VIRTUAL"],
        },
        {
            "full_name": "Meera Nair",
            "email": "dr.nair@healbytes.demo",
            "phone": "+919800000102",
            "specialization": "Dermatology",
            "qualification": "MBBS, MD (Dermatology)",
            "experience_years": 8,
            "consultation_fee": Decimal("600.00"),
            "bio": "Clinical dermatologist specializing in eczema, acne, and tele-dermatology.",
            "clinic_address": "22 SkinWellness Center, Mumbai",
            "consultation_modes": ["VIRTUAL", "IN_PERSON"],
        },
        {
            "full_name": "Rohan Verma",
            "email": "dr.verma@healbytes.demo",
            "phone": "+919800000103",
            "specialization": "General Medicine",
            "qualification": "MBBS, MD (Internal Medicine)",
            "experience_years": 10,
            "consultation_fee": Decimal("500.00"),
            "bio": "Primary care and chronic disease management physician.",
            "clinic_address": "45 Metro Clinic, New Delhi",
            "consultation_modes": ["IN_PERSON", "VIRTUAL"],
        },
    ]

    doctors = []
    for d in doctors_data:
        user = User(
            full_name=d["full_name"],
            email=d["email"],
            phone=d["phone"],
            hashed_password=demo_pw_hash,
            role=UserRole.DOCTOR,
            is_active=True,
        )
        db.add(user)
        db.flush()
        profile = DoctorProfile(
            user_id=user.id,
            specialization=d["specialization"],
            qualification=d["qualification"],
            experience_years=d["experience_years"],
            consultation_fee=d["consultation_fee"],
            bio=d["bio"],
            clinic_address=d["clinic_address"],
            consultation_modes=d["consultation_modes"],
            verification_status=VerificationStatus.VERIFIED.value,
        )
        db.add(profile)
        doctors.append(user)

    # 2. Seed 3 Demo Patients
    patients_data = [
        {
            "full_name": "Ananya Patel",
            "email": "ananya.patient@healbytes.demo",
            "phone": "+919800000201",
            "dob": date(1995, 5, 14),
            "gender": "Female",
            "blood_group": "O+",
            "address": "12 Green Park, Bengaluru",
            "emergency_contact": "+919800000901",
        },
        {
            "full_name": "Kabir Singh",
            "email": "kabir.patient@healbytes.demo",
            "phone": "+919800000202",
            "dob": date(1989, 11, 3),
            "gender": "Male",
            "blood_group": "A+",
            "address": "78 Lakeview Road, Mumbai",
            "emergency_contact": "+919800000902",
        },
        {
            "full_name": "Priya Menon",
            "email": "priya.patient@healbytes.demo",
            "phone": "+919800000203",
            "dob": date(1998, 2, 22),
            "gender": "Female",
            "blood_group": "B+",
            "address": "34 Lotus Enclave, New Delhi",
            "emergency_contact": "+919800000903",
        },
    ]

    patients = []
    for p in patients_data:
        user = User(
            full_name=p["full_name"],
            email=p["email"],
            phone=p["phone"],
            hashed_password=demo_pw_hash,
            role=UserRole.PATIENT,
            is_active=True,
        )
        db.add(user)
        db.flush()
        profile = PatientProfile(
            user_id=user.id,
            date_of_birth=p["dob"],
            gender=p["gender"],
            blood_group=p["blood_group"],
            address=p["address"],
            emergency_contact=p["emergency_contact"],
        )
        db.add(profile)
        patients.append(user)

    db.flush()

    # 3. Seed Availability Slots for next 3 days
    tomorrow = date.today() + timedelta(days=1)
    day_after = date.today() + timedelta(days=2)

    all_slots = []
    for doc in doctors:
        for slot_day in (tomorrow, day_after):
            for hr in (10, 11, 15):
                slot = AvailabilitySlot(
                    doctor_id=doc.id,
                    date=slot_day,
                    start_time=time(hr, 0),
                    end_time=time(hr, 30),
                    slot_duration=30,
                    status=SlotStatus.AVAILABLE,
                )
                db.add(slot)
                all_slots.append(slot)
    db.flush()

    # 4. Seed Demo Appointments in different statuses
    # Pending appointment
    pending_slot = all_slots[0]
    pending_slot.status = SlotStatus.REQUESTED
    appt_pending = Appointment(
        patient_id=patients[0].id,
        doctor_id=doctors[0].id,
        availability_slot_id=pending_slot.id,
        appointment_date=pending_slot.date,
        start_time=pending_slot.start_time,
        end_time=pending_slot.end_time,
        consultation_type=ConsultationType.VIRTUAL,
        status=AppointmentStatus.PENDING,
        reason_for_visit="Routine blood pressure checkup",
    )
    db.add(appt_pending)

    # Approved virtual appointment
    approved_slot = all_slots[1]
    approved_slot.status = SlotStatus.BOOKED
    appt_approved = Appointment(
        patient_id=patients[1].id,
        doctor_id=doctors[0].id,
        availability_slot_id=approved_slot.id,
        appointment_date=approved_slot.date,
        start_time=approved_slot.start_time,
        end_time=approved_slot.end_time,
        consultation_type=ConsultationType.VIRTUAL,
        status=AppointmentStatus.APPROVED,
        reason_for_visit="Follow-up on ECG report",
    )
    db.add(appt_approved)
    db.flush()
    appt_approved.meeting_link = generate_meeting_link(appt_approved.id)

    # Completed appointment
    completed_slot = all_slots[6]
    completed_slot.status = SlotStatus.BOOKED
    appt_completed = Appointment(
        patient_id=patients[0].id,
        doctor_id=doctors[1].id,
        availability_slot_id=completed_slot.id,
        appointment_date=completed_slot.date,
        start_time=completed_slot.start_time,
        end_time=completed_slot.end_time,
        consultation_type=ConsultationType.IN_PERSON,
        status=AppointmentStatus.COMPLETED,
        reason_for_visit="Skin rash evaluation",
    )
    db.add(appt_completed)
    db.flush()

    # 5. Seed Demo Prescription
    prescription = Prescription(
        doctor_id=doctors[1].id,
        patient_id=patients[0].id,
        appointment_id=appt_completed.id,
        diagnosis="Mild contact dermatitis (demo record)",
        medicines=[
            {
                "name": "Cetirizine 10mg",
                "dosage": "10mg",
                "frequency": "Once daily at night",
                "duration": "5 days",
                "instructions": "Take after dinner",
            }
        ],
        dosage_instructions="Apply prescribed moisturizer twice daily.",
        duration="5 days",
        additional_notes="Avoid harsh soaps for 1 week.",
    )
    db.add(prescription)

    # 6. Seed Demo Medical Record Metadata
    record = MedicalRecord(
        patient_id=patients[0].id,
        uploaded_by=patients[0].id,
        appointment_id=appt_pending.id,
        title="Demo Lipid Profile Report",
        description="Sample lab report metadata for frontend testing",
        file_url="/api/v1/files/demo-placeholder",
        file_type="application/pdf",
        file_size=102400,
    )
    db.add(record)

    # 7. Seed Demo Notifications
    db.add(
        Notification(
            user_id=doctors[0].id,
            title="New Appointment Request",
            message=f"{patients[0].full_name} requested a VIRTUAL appointment.",
            notification_type="APPOINTMENT_REQUESTED",
            related_entity_id=appt_pending.id,
            related_entity_type="appointment",
            is_read=False,
        )
    )
    db.add(
        Notification(
            user_id=patients[1].id,
            title="Appointment Approved",
            message=f"Dr. {doctors[0].full_name} approved your virtual consultation.",
            notification_type="APPOINTMENT_APPROVED",
            related_entity_id=appt_approved.id,
            related_entity_type="appointment",
            is_read=False,
        )
    )

    db.commit()
    print("Seeded HealBytes demo data successfully.")


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_database(session)
    finally:
        session.close()
