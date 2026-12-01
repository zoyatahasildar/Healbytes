from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.services.payment_service import payment_service


def _register_patient(
    client: TestClient,
    email: str = "patient1@example.com",
    full_name: str = "Alice Patient",
) -> dict:
    resp = client.post(
        "/api/v1/auth/register/patient",
        json={
            "full_name": full_name,
            "email": email,
            "phone": "+919900001111",
            "password": "Password123",
            "gender": "Female",
            "blood_group": "O+",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _register_doctor(
    client: TestClient,
    email: str = "doctor1@example.com",
    full_name: str = "Dr. Bob Cardio",
    specialization: str = "Cardiology",
    fee: float = 800.0,
) -> dict:
    resp = client.post(
        "/api/v1/auth/register/doctor",
        json={
            "full_name": full_name,
            "email": email,
            "phone": "+919900002222",
            "password": "Password123",
            "specialization": specialization,
            "qualification": "MD, DM",
            "experience_years": 10,
            "consultation_fee": fee,
            "consultation_modes": ["IN_PERSON", "VIRTUAL"],
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["app"] == "HealBytes API"


def test_registration_login_and_role_authorization(client: TestClient):
    p_data = _register_patient(client)
    d_data = _register_doctor(client)

    assert p_data["user"]["role"] == "PATIENT"
    assert "hashed_password" not in p_data["user"]
    assert d_data["user"]["role"] == "DOCTOR"

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register/patient",
        json={
            "full_name": "Dup",
            "email": "patient1@example.com",
            "phone": "+919900001111",
            "password": "Password123",
        },
    )
    assert dup.status_code == 409

    # Login succeeds
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "patient1@example.com", "password": "Password123"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["email"] == "patient1@example.com"

    # Unauthenticated -> 401
    assert client.get("/api/v1/auth/me").status_code == 401

    # Patient cannot access doctor-only endpoint -> 403
    p_headers = _auth_header(p_data["access_token"])
    assert client.get("/api/v1/doctors/me/profile", headers=p_headers).status_code == 403

    # Doctor cannot access patient-only endpoint -> 403
    d_headers = _auth_header(d_data["access_token"])
    assert client.get("/api/v1/patients/me/profile", headers=d_headers).status_code == 403


def test_doctor_profile_and_search(client: TestClient):
    d1 = _register_doctor(
        client,
        email="cardio@example.com",
        full_name="Aarav Sharma",
        specialization="Cardiology",
        fee=900.0,
    )
    _register_doctor(
        client,
        email="derm@example.com",
        full_name="Meera Nair",
        specialization="Dermatology",
        fee=500.0,
    )

    doc_id = d1["user"]["id"]
    prof_resp = client.get(f"/api/v1/doctors/{doc_id}")
    assert prof_resp.status_code == 200
    assert prof_resp.json()["specialization"] == "Cardiology"

    search_resp = client.get(
        "/api/v1/doctors/search",
        params={"specialization": "Cardio", "min_fee": 700, "max_fee": 1000},
    )
    assert search_resp.status_code == 200
    results = search_resp.json()
    assert len(results) == 1
    assert results[0]["full_name"] == "Aarav Sharma"


def test_availability_overlap_and_past_date_prevention(client: TestClient):
    d = _register_doctor(client)
    d_headers = _auth_header(d["access_token"])
    future_date = (date.today() + timedelta(days=2)).isoformat()
    past_date = (date.today() - timedelta(days=1)).isoformat()

    # Past date blocked
    past_resp = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": past_date,
            "start_time": "10:00:00",
            "end_time": "10:30:00",
            "slot_duration": 30,
        },
    )
    assert past_resp.status_code == 400

    # Valid slot created
    ok_resp = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "10:00:00",
            "end_time": "10:30:00",
            "slot_duration": 30,
        },
    )
    assert ok_resp.status_code == 201

    # Overlapping slot blocked
    overlap_resp = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "10:15:00",
            "end_time": "10:45:00",
            "slot_duration": 30,
        },
    )
    assert overlap_resp.status_code == 409


def test_appointment_workflow_double_booking_and_cancellation(client: TestClient):
    p1 = _register_patient(client, email="p1@example.com", full_name="Patient One")
    p2 = _register_patient(client, email="p2@example.com", full_name="Patient Two")
    d = _register_doctor(client)

    p1_headers = _auth_header(p1["access_token"])
    p2_headers = _auth_header(p2["access_token"])
    d_headers = _auth_header(d["access_token"])
    doc_id = d["user"]["id"]

    future_date = (date.today() + timedelta(days=3)).isoformat()
    slot1 = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "11:00:00",
            "end_time": "11:30:00",
            "slot_duration": 30,
        },
    ).json()
    slot2 = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "12:00:00",
            "end_time": "12:30:00",
            "slot_duration": 30,
        },
    ).json()

    # Patient 1 requests slot1 -> PENDING
    req1 = client.post(
        "/api/v1/appointments",
        headers=p1_headers,
        json={
            "doctor_id": doc_id,
            "availability_slot_id": slot1["id"],
            "consultation_type": "VIRTUAL",
            "reason_for_visit": "Chest discomfort",
        },
    )
    assert req1.status_code == 201
    appt1 = req1.json()
    assert appt1["status"] == "PENDING"
    assert appt1["meeting_link"] is None

    # Double booking on slot1 prevented
    req_dup = client.post(
        "/api/v1/appointments",
        headers=p2_headers,
        json={
            "doctor_id": doc_id,
            "availability_slot_id": slot1["id"],
            "consultation_type": "VIRTUAL",
        },
    )
    assert req_dup.status_code == 409

    # Doctor approves appt1 -> APPROVED + virtual meeting link
    approve_resp = client.post(
        f"/api/v1/appointments/{appt1['id']}/approve", headers=d_headers
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "APPROVED"
    assert approve_resp.json()["meeting_link"] is not None

    # Patient 2 requests slot2, then doctor rejects -> REJECTED and slot2 becomes AVAILABLE
    req2 = client.post(
        "/api/v1/appointments",
        headers=p2_headers,
        json={
            "doctor_id": doc_id,
            "availability_slot_id": slot2["id"],
            "consultation_type": "IN_PERSON",
        },
    ).json()
    reject_resp = client.post(
        f"/api/v1/appointments/{req2['id']}/reject",
        headers=d_headers,
        json={"rejection_reason": "Emergency surgery"},
    )
    assert reject_resp.status_code == 200
    assert reject_resp.json()["status"] == "REJECTED"

    # Patient 1 cancels appt1
    cancel_resp = client.post(
        f"/api/v1/appointments/{appt1['id']}/cancel",
        headers=p1_headers,
        json={"reason": "Rescheduling later"},
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "CANCELLED"


def test_privacy_cross_patient_and_unauthorized_doctor(client: TestClient):
    p1 = _register_patient(client, email="priv1@example.com")
    p2 = _register_patient(client, email="priv2@example.com")
    d = _register_doctor(client, email="privdoc@example.com")

    p1_headers = _auth_header(p1["access_token"])
    d_headers = _auth_header(d["access_token"])

    # Patient 1 cannot view Patient 2's profile
    assert (
        client.get(f"/api/v1/patients/{p2['user']['id']}", headers=p1_headers).status_code
        == 403
    )

    # Doctor without appointment relationship cannot view Patient 2's profile
    assert (
        client.get(f"/api/v1/patients/{p2['user']['id']}", headers=d_headers).status_code
        == 403
    )


def test_notifications_files_prescriptions_and_payments(client: TestClient):
    p = _register_patient(client, email="flow_p@example.com")
    d = _register_doctor(client, email="flow_d@example.com", fee=750.0)
    p_headers = _auth_header(p["access_token"])
    d_headers = _auth_header(d["access_token"])

    future_date = (date.today() + timedelta(days=4)).isoformat()
    slot = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "14:00:00",
            "end_time": "14:30:00",
            "slot_duration": 30,
        },
    ).json()

    appt = client.post(
        "/api/v1/appointments",
        headers=p_headers,
        json={
            "doctor_id": d["user"]["id"],
            "availability_slot_id": slot["id"],
            "consultation_type": "VIRTUAL",
        },
    ).json()

    # Doctor should have received an unread notification
    doc_notifs = client.get("/api/v1/notifications/unread", headers=d_headers)
    assert doc_notifs.status_code == 200
    assert len(doc_notifs.json()) >= 1
    notif_id = doc_notifs.json()[0]["id"]

    # Patient cannot mark doctor's notification as read
    assert (
        client.patch(
            f"/api/v1/notifications/{notif_id}/read", headers=p_headers
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/notifications/{notif_id}/read", headers=d_headers
        ).status_code
        == 200
    )

    # Approve appointment
    client.post(f"/api/v1/appointments/{appt['id']}/approve", headers=d_headers)

    # File validation: reject .exe
    bad_file = client.post(
        "/api/v1/files/upload",
        headers=p_headers,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_file.status_code == 400

    # Valid PDF upload
    good_file = client.post(
        "/api/v1/files/upload",
        headers=p_headers,
        data={"appointment_id": str(appt["id"])},
        files={"file": ("report.pdf", b"%PDF-1.4 test content", "application/pdf")},
    )
    assert good_file.status_code == 201
    file_id = good_file.json()["id"]

    # Authorized doctor can download
    dl = client.get(f"/api/v1/files/{file_id}", headers=d_headers)
    assert dl.status_code == 200

    # Prescription creation & PDF
    rx_resp = client.post(
        "/api/v1/prescriptions",
        headers=d_headers,
        json={
            "patient_id": p["user"]["id"],
            "appointment_id": appt["id"],
            "diagnosis": "Seasonal allergy",
            "medicines": [
                {
                    "name": "Loratadine 10mg",
                    "dosage": "10mg",
                    "frequency": "Once daily",
                    "duration": "7 days",
                }
            ],
        },
    )
    assert rx_resp.status_code == 201
    rx_id = rx_resp.json()["id"]
    pdf_resp = client.get(f"/api/v1/prescriptions/{rx_id}/pdf", headers=p_headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"

    # Payment order creation & verification
    order_resp = client.post(
        "/api/v1/payments/create-order",
        headers=p_headers,
        json={"appointment_id": appt["id"], "currency": "INR"},
    )
    assert order_resp.status_code == 201
    order_data = order_resp.json()
    order_id = order_data["order_id"]

    # Invalid signature fails
    bad_verify = client.post(
        "/api/v1/payments/verify",
        headers=p_headers,
        json={
            "appointment_id": appt["id"],
            "razorpay_order_id": order_id,
            "razorpay_payment_id": "pay_dev_123",
            "razorpay_signature": "invalid_sig",
        },
    )
    assert bad_verify.status_code == 400

    # Create fresh order and verify with valid HMAC signature
    order_resp2 = client.post(
        "/api/v1/payments/create-order",
        headers=p_headers,
        json={"appointment_id": appt["id"], "currency": "INR"},
    )
    order_id2 = order_resp2.json()["order_id"]
    pay_id2 = "pay_dev_valid_999"
    valid_sig = payment_service.generate_expected_signature(order_id2, pay_id2)

    ok_verify = client.post(
        "/api/v1/payments/verify",
        headers=p_headers,
        json={
            "appointment_id": appt["id"],
            "razorpay_order_id": order_id2,
            "razorpay_payment_id": pay_id2,
            "razorpay_signature": valid_sig,
            "payment_method": "upi",
        },
    )
    assert ok_verify.status_code == 200
    assert ok_verify.json()["status"] == "SUCCESS"

    earnings = client.get("/api/v1/doctors/me/earnings", headers=d_headers)
    assert earnings.status_code == 200
    assert float(earnings.json()["total_earnings"]) == 750.0
    assert float(earnings.json()["withdrawable_balance"]) == 0.0
    assert earnings.json()["payouts_supported"] is False


def test_availability_date_update_and_recurring_config(client: TestClient):
    d_data = _register_doctor(client, email="doc_avail@example.com")
    d_headers = _auth_header(d_data["access_token"])

    future_day = (date.today() + timedelta(days=5)).isoformat()
    next_day = (date.today() + timedelta(days=6)).isoformat()

    created = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_day,
            "start_time": "09:00:00",
            "end_time": "09:30:00",
            "slot_duration": 30,
        },
    )
    assert created.status_code == 201, created.text
    slot_id = created.json()["id"]

    # Previously failed with 422 Input should be None due to Pydantic field name shadowing `date`
    updated = client.put(
        f"/api/v1/doctors/me/availability/{slot_id}",
        headers=d_headers,
        json={
            "date": next_day,
            "start_time": "10:00:00",
            "end_time": "10:30:00",
            "slot_duration": 30,
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["date"] == next_day

    # Toggle doctor online status
    online_off = client.patch(
        "/api/v1/doctors/me/online-status",
        headers=d_headers,
        json={"is_online": False},
    )
    assert online_off.status_code == 200
    assert online_off.json()["is_online"] is False

    # Save weekly schedule, date override, breaks, and unavailable leave date
    leave_day = (date.today() + timedelta(days=3)).isoformat()
    override_day = (date.today() + timedelta(days=2)).isoformat()
    cfg_resp = client.put(
        "/api/v1/doctors/me/availability/config",
        headers=d_headers,
        json={
            "timezone": "Asia/Kolkata",
            "slot_duration_minutes": 30,
            "weekly_schedule": [
                {
                    "day": d,
                    "enabled": True,
                    "working_intervals": [{"id": f"w_{d}", "start_time": "09:00", "end_time": "12:00"}],
                    "breaks": [{"id": f"b_{d}", "start_time": "10:00", "end_time": "10:30"}],
                }
                for d in ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
            ],
            "date_overrides": [
                {
                    "id": "ovr_1",
                    "date": override_day,
                    "reason": "Evening clinic",
                    "working_intervals": [{"id": "w_ovr", "start_time": "17:00", "end_time": "18:00"}],
                    "breaks": [],
                }
            ],
            "unavailable_dates": [{"id": "leave_1", "date": leave_day, "reason": "Conference"}],
        },
    )
    assert cfg_resp.status_code == 200, cfg_resp.text
    assert cfg_resp.json()["timezone"] == "Asia/Kolkata"

    gen_resp = client.post(
        "/api/v1/doctors/me/availability/generate-slots",
        headers=d_headers,
        json={"start_date": (date.today() + timedelta(days=1)).isoformat(), "days": 7},
    )
    assert gen_resp.status_code == 200, gen_resp.text
    gen_data = gen_resp.json()
    assert gen_data["created_count"] > 0
    gen_dates = {s["date"] for s in gen_data["slots"]}
    assert leave_day not in gen_dates
    assert override_day in gen_dates


def test_doctor_patients_consultations_and_prescription_lifecycle(client: TestClient):
    p_data = _register_patient(client, email="pat_care@example.com", full_name="Care Patient")
    p_other = _register_patient(client, email="pat_other@example.com", full_name="Other Patient")
    d_data = _register_doctor(client, email="doc_care@example.com", full_name="Dr. Care")
    d_other = _register_doctor(client, email="doc_other@example.com", full_name="Dr. Stranger")

    p_headers = _auth_header(p_data["access_token"])
    d_headers = _auth_header(d_data["access_token"])
    d_other_headers = _auth_header(d_other["access_token"])

    day = (date.today() + timedelta(days=4)).isoformat()
    slot_a = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={"date": day, "start_time": "11:00:00", "end_time": "11:30:00", "slot_duration": 30},
    ).json()
    slot_b = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_other_headers,
        json={"date": day, "start_time": "11:00:00", "end_time": "11:30:00", "slot_duration": 30},
    ).json()

    appt = client.post(
        "/api/v1/appointments",
        headers=p_headers,
        json={
            "doctor_id": d_data["user"]["id"],
            "availability_slot_id": slot_a["id"],
            "consultation_type": "VIRTUAL",
            "reason_for_visit": "Follow-up consultation",
        },
    )
    assert appt.status_code == 201
    appt_id = appt.json()["id"]

    # Patient overlapping appointment prevention
    overlap_appt = client.post(
        "/api/v1/appointments",
        headers=p_headers,
        json={
            "doctor_id": d_other["user"]["id"],
            "availability_slot_id": slot_b["id"],
            "consultation_type": "VIRTUAL",
        },
    )
    assert overlap_appt.status_code == 409

    assert client.post(f"/api/v1/appointments/{appt_id}/approve", headers=d_headers).status_code == 200
    started = client.post(f"/api/v1/appointments/{appt_id}/start", headers=d_headers)
    assert started.status_code == 200
    assert started.json()["status"] == "IN_PROGRESS"

    completed = client.post(
        f"/api/v1/appointments/{appt_id}/complete",
        headers=d_headers,
        json={"consultation_notes": "Patient stable", "clinical_assessment": "Mild seasonal rhinitis"},
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "COMPLETED"
    assert completed.json()["clinical_assessment"] == "Mild seasonal rhinitis"

    # Doctor patient list & unauthorized cross-doctor restriction
    pts = client.get("/api/v1/doctors/me/patients", headers=d_headers)
    assert pts.status_code == 200
    assert pts.json()["total"] == 1
    pt_id = p_data["user"]["id"]
    assert client.get(f"/api/v1/doctors/me/patients/{pt_id}", headers=d_headers).status_code == 200
    assert client.get(f"/api/v1/doctors/me/patients/{pt_id}", headers=d_other_headers).status_code == 403
    assert client.get(f"/api/v1/doctors/me/patients/{p_other['user']['id']}", headers=d_headers).status_code == 403

    # Medical record upload & doctor authorization
    rec_resp = client.post(
        "/api/v1/medical-records",
        headers=d_headers,
        json={
            "patient_id": pt_id,
            "appointment_id": appt_id,
            "title": "CBC Report",
            "category": "laboratory_report",
            "source_facility": "HealBytes Labs",
            "file_url": "/api/v1/files/1",
            "file_type": "application/pdf",
            "file_size": 2048,
        },
    )
    assert rec_resp.status_code == 201
    assert rec_resp.json()["category"] == "laboratory_report"
    assert client.get(f"/api/v1/medical-records/patient/{pt_id}", headers=d_headers).status_code == 200
    assert client.get(f"/api/v1/medical-records/patient/{pt_id}", headers=d_other_headers).status_code == 403

    # Prescription draft -> update -> issue -> immutable 409 -> amend -> cancel
    draft_resp = client.post(
        "/api/v1/prescriptions",
        headers=d_headers,
        json={
            "patient_id": pt_id,
            "appointment_id": appt_id,
            "status": "DRAFT",
            "diagnosis": "Allergic rhinitis",
            "medicines": [
                {"name": "Cetirizine", "strength": "10mg", "dosage": "1 tab", "frequency": "Night", "duration": "5 days"}
            ],
        },
    )
    assert draft_resp.status_code == 201
    rx_id = draft_resp.json()["id"]
    assert draft_resp.json()["status"] == "DRAFT"

    # Patient cannot read draft (neither via /prescriptions/{id} nor /patients/me/prescriptions)
    assert client.get(f"/api/v1/prescriptions/{rx_id}", headers=p_headers).status_code == 403
    my_rx_before_issue = client.get("/api/v1/patients/me/prescriptions", headers=p_headers)
    assert my_rx_before_issue.status_code == 200
    assert all(item["id"] != rx_id for item in my_rx_before_issue.json())

    # Doctor prescription filter by patient_id
    doc_rx_filtered = client.get(
        "/api/v1/doctors/me/prescriptions",
        params={"patient_id": pt_id},
        headers=d_headers,
    )
    assert doc_rx_filtered.status_code == 200
    assert len(doc_rx_filtered.json()) == 1
    doc_rx_other = client.get(
        "/api/v1/doctors/me/prescriptions",
        params={"patient_id": p_other["user"]["id"]},
        headers=d_headers,
    )
    assert doc_rx_other.status_code == 200
    assert doc_rx_other.json() == []

    upd_draft = client.put(
        f"/api/v1/prescriptions/{rx_id}",
        headers=d_headers,
        json={"diagnosis": "Seasonal allergic rhinitis"},
    )
    assert upd_draft.status_code == 200
    assert upd_draft.json()["diagnosis"] == "Seasonal allergic rhinitis"

    issued = client.post(f"/api/v1/prescriptions/{rx_id}/issue", headers=d_headers)
    assert issued.status_code == 200
    assert issued.json()["status"] == "ISSUED"

    # Cannot silently mutate issued prescription
    blocked_edit = client.put(
        f"/api/v1/prescriptions/{rx_id}",
        headers=d_headers,
        json={"diagnosis": "Tampered"},
    )
    assert blocked_edit.status_code == 409

    amended = client.post(
        f"/api/v1/prescriptions/{rx_id}/amend",
        headers=d_headers,
        json={
            "diagnosis": "Seasonal allergic rhinitis (updated)",
            "medicines": [
                {"name": "Loratadine", "strength": "10mg", "dosage": "1 tab", "frequency": "Morning", "duration": "7 days"}
            ],
            "amendment_note": "Switched antihistamine",
        },
    )
    assert amended.status_code == 201
    assert amended.json()["supersedes_prescription_id"] == rx_id

    cancelled = client.post(
        f"/api/v1/prescriptions/{rx_id}/cancel",
        headers=d_headers,
        json={"reason": "Superseded by amended prescription"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"

    # Messaging contacts & conversation mark read
    contacts = client.get("/api/v1/messages/contacts", headers=d_headers)
    assert contacts.status_code == 200
    assert len(contacts.json()) == 1

    # Unlinked patient cannot message doctor
    unlinked_msg = client.post(
        "/api/v1/messages",
        headers=_auth_header(p_other["access_token"]),
        json={"receiver_id": d_data["user"]["id"], "content": "Hello stranger"},
    )
    assert unlinked_msg.status_code == 403

    # Linked patient can send REST and WebSocket messages
    conv_id = contacts.json()[0]["conversation_id"]
    sent_rest = client.post(
        "/api/v1/messages",
        headers=p_headers,
        json={
            "receiver_id": d_data["user"]["id"],
            "content": "Checking in before visit",
            "appointment_id": appt_id,
        },
    )
    assert sent_rest.status_code == 201

    with client.websocket_connect(
        f"/api/v1/ws/chat/{conv_id}?token={d_data['access_token']}"
    ) as ws:
        ws.send_json({"content": "See you at 11 AM!", "appointment_id": appt_id})
        ws_msg = ws.receive_json()
        assert ws_msg["content"] == "See you at 11 AM!"
        assert ws_msg["conversation_id"] == conv_id


def test_password_change_and_reset_flow(client: TestClient, db_session):
    from app.models.password_reset import PasswordResetToken
    from app.routers.auth import _hash_reset_token

    p_data = _register_patient(client, email="pw_user@example.com")
    headers = _auth_header(p_data["access_token"])

    # Change password validates current password
    bad_chg = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "WrongPassword1", "new_password": "NewPassword123"},
    )
    assert bad_chg.status_code == 401

    ok_chg = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "Password123", "new_password": "NewPassword123"},
    )
    assert ok_chg.status_code == 200

    # Forgot password creates reset record cleanly
    fp = client.post("/api/v1/auth/forgot-password", json={"email": "pw_user@example.com"})
    assert fp.status_code == 200
    row = db_session.query(PasswordResetToken).first()
    assert row is not None

    # Insert known reset token hash to exercise /auth/reset-password end-to-end
    raw_token = "verified_test_reset_token_123456"
    row.token_hash = _hash_reset_token(raw_token)
    db_session.commit()

    rp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "FinalPassword123"},
    )
    assert rp.status_code == 200

    # Reuse of consumed token must be rejected
    reused_rp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "AnotherPassword123"},
    )
    assert reused_rp.status_code == 400

    # Expired reset token must be rejected
    expired_raw = "expired_test_reset_token_123456"
    db_session.add(
        PasswordResetToken(
            user_id=p_data["user"]["id"],
            token_hash=_hash_reset_token(expired_raw),
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
        )
    )
    db_session.commit()
    expired_rp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": expired_raw, "new_password": "AnotherPassword123"},
    )
    assert expired_rp.status_code == 400

    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "pw_user@example.com", "password": "FinalPassword123"},
        ).status_code
        == 200
    )


def test_payment_simulate_complete_and_empty_body_amend(client: TestClient):
    p = _register_patient(client, email="sim_pay_p@example.com")
    d = _register_doctor(client, email="sim_pay_d@example.com", fee=800.0)
    p_headers = _auth_header(p["access_token"])
    d_headers = _auth_header(d["access_token"])

    future_date = (date.today() + timedelta(days=3)).isoformat()
    slot = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "11:00:00",
            "end_time": "11:30:00",
        },
    ).json()

    appt = client.post(
        "/api/v1/appointments",
        headers=p_headers,
        json={
            "doctor_id": d["user"]["id"],
            "availability_slot_id": slot["id"],
            "consultation_type": "IN_PERSON",
        },
    ).json()
    client.post(f"/api/v1/appointments/{appt['id']}/approve", headers=d_headers)

    # Create Razorpay demo order and simulate sandbox completion
    order_res = client.post(
        "/api/v1/payments/create-order",
        headers=p_headers,
        json={"appointment_id": appt["id"]},
    )
    assert order_res.status_code == 201
    order_data = order_res.json()

    sim_res = client.post(
        "/api/v1/payments/simulate-complete",
        headers=p_headers,
        json={
            "appointment_id": appt["id"],
            "razorpay_order_id": order_data["order_id"],
            "payment_method": "upi_test",
        },
    )
    assert sim_res.status_code == 200
    assert sim_res.json()["status"] == "SUCCESS"

    earnings = client.get("/api/v1/doctors/me/earnings", headers=d_headers)
    assert earnings.status_code == 200
    earnings_json = earnings.json()
    assert float(earnings_json["total_earnings"]) == 800.0
    assert float(earnings_json["withdrawable_balance"]) == 0.0
    assert earnings_json["payouts_supported"] is False

    # Empty-body amend creates a DRAFT copy superseding the issued prescription
    rx_res = client.post(
        "/api/v1/prescriptions",
        headers=d_headers,
        json={
            "patient_id": p["user"]["id"],
            "appointment_id": appt["id"],
            "diagnosis": "Tension headache",
            "medicines": [
                {
                    "name": "Ibuprofen",
                    "strength": "400mg",
                    "dosage": "1 tab",
                    "frequency": "PRN",
                    "duration": "3 days",
                }
            ],
            "status": "ISSUED",
        },
    )
    assert rx_res.status_code == 201
    issued_id = rx_res.json()["id"]

    draft_amend = client.post(
        f"/api/v1/prescriptions/{issued_id}/amend",
        headers=d_headers,
    )
    assert draft_amend.status_code == 201
    draft_json = draft_amend.json()
    assert draft_json["status"] == "DRAFT"
    assert draft_json["supersedes_prescription_id"] == issued_id

    # Spoofed MIME type on disallowed extension rejected
    spoofed = client.post(
        "/api/v1/files/upload",
        headers=p_headers,
        files={"file": ("payload.exe", b"MZ...", "application/pdf")},
    )
    assert spoofed.status_code == 400

    # Unlinked patient upload blocked from other doctors; unauthorized PDF blocked
    private_file = client.post(
        "/api/v1/files/upload",
        headers=p_headers,
        files={"file": ("private_scan.pdf", b"%PDF-1.4 scan", "application/pdf")},
    )
    assert private_file.status_code == 201
    p_other = _register_patient(client, email="other_audit_p@example.com")
    other_headers = _auth_header(p_other["access_token"])
    assert (
        client.get(
            f"/api/v1/files/{private_file.json()['id']}", headers=other_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/files/{private_file.json()['id']}", headers=d_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/prescriptions/{issued_id}/pdf", headers=other_headers
        ).status_code
        == 403
    )

