from datetime import date, timedelta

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
