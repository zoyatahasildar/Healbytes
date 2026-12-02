from datetime import date, timedelta
import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app.core.config import settings
from app.models.doctor_profile import DoctorProfile
from app.models.notification import Notification
from app.services.payment_service import payment_service


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _register_patient(client: TestClient, email: str, full_name: str = "Test Patient") -> dict:
    resp = client.post(
        "/api/v1/auth/register/patient",
        json={
            "full_name": full_name,
            "email": email,
            "phone": "+919900001234",
            "password": "Password123",
            "gender": "Female",
            "blood_group": "O+",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _register_doctor(
    client: TestClient,
    email: str,
    full_name: str = "Dr. Test Clinician",
    specialization: str = "Cardiology",
    fee: float = 800.0,
) -> dict:
    resp = client.post(
        "/api/v1/auth/register/doctor",
        json={
            "full_name": full_name,
            "email": email,
            "phone": "+919900005678",
            "password": "Password123",
            "specialization": specialization,
            "qualification": "MD",
            "experience_years": 9,
            "consultation_fee": fee,
            "consultation_modes": ["IN_PERSON", "VIRTUAL"],
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _book_and_approve(client: TestClient, p_headers: dict, d_headers: dict, doc_id: int) -> int:
    future_date = (date.today() + timedelta(days=3)).isoformat()
    slot = client.post(
        "/api/v1/doctors/me/availability",
        headers=d_headers,
        json={
            "date": future_date,
            "start_time": "10:00:00",
            "end_time": "10:30:00",
            "slot_duration": 30,
        },
    )
    assert slot.status_code == 201, slot.text
    appt = client.post(
        "/api/v1/appointments",
        headers=p_headers,
        json={
            "doctor_id": doc_id,
            "availability_slot_id": slot.json()["id"],
            "consultation_type": "VIRTUAL",
            "reason_for_visit": "Clinical checkup",
        },
    )
    assert appt.status_code == 201, appt.text
    appt_id = appt.json()["id"]
    appr = client.post(f"/api/v1/appointments/{appt_id}/approve", headers=d_headers)
    assert appr.status_code == 200, appr.text
    return appt_id


def test_prescription_authorization_and_inline_pdf(client: TestClient):
    p1 = _register_patient(client, "rx_p1@example.com", "Ananya Patient")
    p2 = _register_patient(client, "rx_p2@example.com", "Other Patient")
    d = _register_doctor(client, "rx_doc@example.com", "Aarav Sharma")
    p1_h = _auth_header(p1["access_token"])
    p2_h = _auth_header(p2["access_token"])
    d_h = _auth_header(d["access_token"])

    _book_and_approve(client, p1_h, d_h, d["user"]["id"])

    # Unauthorized patient (no appointment relationship) rejected
    unauth_rx = client.post(
        "/api/v1/prescriptions",
        headers=d_h,
        json={
            "patient_id": p2["user"]["id"],
            "status": "ISSUED",
            "diagnosis": "Hypertension",
            "medicines": [
                {"name": "Amlodipine", "strength": "5mg", "dosage": "1 tab", "frequency": "OD", "duration": "30 days"}
            ],
        },
    )
    assert unauth_rx.status_code == 400

    # Authorized patient draft -> issue -> patient view + inline PDF
    draft = client.post(
        "/api/v1/prescriptions",
        headers=d_h,
        json={
            "patient_id": p1["user"]["id"],
            "status": "DRAFT",
            "diagnosis": "Seasonal rhinitis",
            "medicines": [
                {"name": "Cetirizine", "strength": "10mg", "dosage": "1 tab", "frequency": "HS", "duration": "5 days"}
            ],
        },
    )
    assert draft.status_code == 201
    rx_id = draft.json()["id"]

    issued = client.post(f"/api/v1/prescriptions/{rx_id}/issue", headers=d_h)
    assert issued.status_code == 200
    assert issued.json()["status"] == "ISSUED"

    my_rx = client.get("/api/v1/prescriptions/my", headers=p1_h)
    assert my_rx.status_code == 200
    assert any(item["id"] == rx_id for item in my_rx.json())

    inline_pdf = client.get(f"/api/v1/prescriptions/{rx_id}/pdf?inline=true", headers=p1_h)
    assert inline_pdf.status_code == 200
    assert inline_pdf.headers["content-disposition"].startswith("inline;")

    # Another patient blocked
    assert client.get(f"/api/v1/prescriptions/{rx_id}", headers=p2_h).status_code == 403
    assert client.get(f"/api/v1/prescriptions/{rx_id}/pdf", headers=p2_h).status_code == 403


def test_patient_medical_record_upload_notifies_doctor_and_allows_inline_view(client: TestClient):
    p = _register_patient(client, "mr_pat@example.com", "Meera Patient")
    d_auth = _register_doctor(client, "mr_doc@example.com", "Rohan Verma")
    d_other = _register_doctor(client, "mr_other@example.com", "Other Doctor")
    p_h = _auth_header(p["access_token"])
    d_h = _auth_header(d_auth["access_token"])
    d_other_h = _auth_header(d_other["access_token"])

    appt_id = _book_and_approve(client, p_h, d_h, d_auth["user"]["id"])

    up = client.post(
        "/api/v1/files/upload",
        headers=p_h,
        files={"file": ("lab_cbc.pdf", b"%PDF-1.4 test lab", "application/pdf")},
    )
    assert up.status_code == 201, up.text
    file_url = up.json()["file_url"]

    rec = client.post(
        "/api/v1/medical-records",
        headers=p_h,
        json={
            "appointment_id": appt_id,
            "title": "Complete Blood Count",
            "category": "laboratory_report",
            "source_facility": "Apollo Diagnostics",
            "file_url": file_url,
            "file_type": "application/pdf",
            "file_size": up.json()["file_size"],
        },
    )
    assert rec.status_code == 201, rec.text

    # Caring doctor sees matching count AND actual records in detail endpoint
    directory = client.get("/api/v1/doctors/me/patients", headers=d_h).json()
    assert directory["total"] == 1
    assert directory["items"][0]["medical_records_count"] == 1

    detail = client.get(f"/api/v1/doctors/me/patients/{p['user']['id']}", headers=d_h)
    assert detail.status_code == 200
    assert len(detail.json()["medical_records"]) == 1
    assert detail.json()["medical_records"][0]["title"] == "Complete Blood Count"

    # Caring doctor received notification
    notifs = client.get("/api/v1/notifications/unread", headers=d_h).json()
    assert any(n["notification_type"] == "MEDICAL_RECORD_ADDED" for n in notifs)

    # Caring doctor can view inline; unauthorized doctor gets 403
    inline_file = client.get(f"{file_url}?inline=true", headers=d_h)
    assert inline_file.status_code == 200
    assert "inline" in inline_file.headers.get("content-disposition", "")

    assert client.get(file_url, headers=d_other_h).status_code == 403
    assert client.get(f"/api/v1/doctors/me/patients/{p['user']['id']}", headers=d_other_h).status_code == 403


def test_bidirectional_message_notifications_websocket_and_idempotency(
    client: TestClient, db_session
):
    p = _register_patient(client, "msg_p@example.com", "Ananya Patel")
    d = _register_doctor(client, "msg_d@example.com", "Aarav Sharma")
    p_h = _auth_header(p["access_token"])
    d_h = _auth_header(d["access_token"])

    appt_id = _book_and_approve(client, p_h, d_h, d["user"]["id"])

    # Connect patient to real-time notification WebSocket
    with client.websocket_connect(f"/api/v1/ws/notifications?token={p['access_token']}") as p_ws:
        hello = p_ws.receive_json()
        assert hello["event"] == "notifications.connected"

        # Doctor sends message with idempotency key (retry should NOT duplicate)
        payload = {
            "receiver_id": p["user"]["id"],
            "content": "Your test results are available.",
            "appointment_id": appt_id,
            "client_message_id": "idem-msg-001",
        }
        m1 = client.post("/api/v1/messages", headers=d_h, json=payload)
        m2 = client.post("/api/v1/messages", headers=d_h, json=payload)
        assert m1.status_code == 201
        assert m2.status_code == 201
        assert m1.json()["id"] == m2.json()["id"]

        ws_event = p_ws.receive_json()
        assert ws_event["event"] == "notification.created"
        assert ws_event["notification"]["notification_type"] == "NEW_MESSAGE"
        assert "Dr. Aarav Sharma" in ws_event["notification"]["message"]

    # Exactly 1 NEW_MESSAGE notification persisted for patient despite retry
    p_msg_notifs = (
        db_session.query(Notification)
        .filter(
            Notification.user_id == p["user"]["id"],
            Notification.notification_type == "NEW_MESSAGE",
        )
        .all()
    )
    assert len(p_msg_notifs) == 1

    # Patient sends message -> Doctor receives notification
    p_send = client.post(
        "/api/v1/messages",
        headers=p_h,
        json={
            "receiver_id": d["user"]["id"],
            "content": "I would like to discuss my report.",
            "appointment_id": appt_id,
        },
    )
    assert p_send.status_code == 201
    d_unread = client.get("/api/v1/notifications/unread", headers=d_h).json()
    assert any(
        n["notification_type"] == "NEW_MESSAGE" and "Ananya Patel" in n["message"]
        for n in d_unread
    )


def test_razorpay_qr_order_idempotent_webhook_and_prod_sim_guard(
    client: TestClient, monkeypatch, db_session
):
    p = _register_patient(client, "pay_p@example.com", "Pay Patient")
    d = _register_doctor(client, "pay_d@example.com", "Pay Doctor", fee=600.0)
    p_h = _auth_header(p["access_token"])
    d_h = _auth_header(d["access_token"])
    appt_id = _book_and_approve(client, p_h, d_h, d["user"]["id"])

    # Simulate configured Razorpay test mode client with QR API enabled
    class FakeOrder:
        def create(self, data):
            return {"id": "order_rzp_test_001", "amount": data["amount"], "currency": data["currency"]}

    class FakeQrcode:
        def create(self, data):
            return {"id": "qr_rzp_test_001", "image_url": "https://rzp.io/i/test_qr_001"}

        def fetch_all_payments(self, qr_id):
            return {"items": []}

    class FakeClient:
        order = FakeOrder()
        qrcode = FakeQrcode()

    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_12345")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", "rzp_test_secret_12345")
    monkeypatch.setattr(settings, "RAZORPAY_WEBHOOK_SECRET", "whsec_test_12345")
    monkeypatch.setattr(payment_service, "_get_client", lambda: FakeClient())

    order_res = client.post(
        "/api/v1/payments/create-order",
        headers=p_h,
        json={"appointment_id": appt_id, "currency": "INR"},
    )
    assert order_res.status_code == 201, order_res.text
    order_json = order_res.json()
    assert order_json["mode"] == "razorpay_test"
    assert order_json["qr_available"] is True
    assert order_json["qr_code_id"] == "qr_rzp_test_001"
    assert order_json["qr_image_url"] == "https://rzp.io/i/test_qr_001"

    # Simulated endpoint blocked when Razorpay keys are configured
    blocked_sim = client.post(
        "/api/v1/payments/simulate-complete",
        headers=p_h,
        json={"appointment_id": appt_id, "razorpay_order_id": order_json["order_id"]},
    )
    assert blocked_sim.status_code == 403

    # Signed webhook settles payment idempotently
    webhook_body = json.dumps(
        {
            "event": "qr_code.credited",
            "payload": {
                "payment": {"entity": {"id": "pay_qr_001", "order_id": "order_rzp_test_001", "method": "upi"}},
                "qr_code": {"entity": {"id": "qr_rzp_test_001"}},
            },
        }
    ).encode("utf-8")
    sig = hmac.new(b"whsec_test_12345", webhook_body, hashlib.sha256).hexdigest()

    bad_wh = client.post(
        "/api/v1/payments/webhook",
        content=webhook_body,
        headers={"X-Razorpay-Signature": "bad_sig"},
    )
    assert bad_wh.status_code == 401

    wh1 = client.post(
        "/api/v1/payments/webhook",
        content=webhook_body,
        headers={"X-Razorpay-Signature": sig},
    )
    assert wh1.status_code == 200
    assert wh1.json()["idempotent"] is False

    wh2 = client.post(
        "/api/v1/payments/webhook",
        content=webhook_body,
        headers={"X-Razorpay-Signature": sig},
    )
    assert wh2.status_code == 200
    assert wh2.json()["idempotent"] is True

    # Only 1 PAYMENT_RECEIVED notification emitted to doctor despite duplicate webhook
    doc_pay_notifs = (
        db_session.query(Notification)
        .filter(
            Notification.user_id == d["user"]["id"],
            Notification.notification_type == "PAYMENT_RECEIVED",
        )
        .all()
    )
    assert len(doc_pay_notifs) == 1

    earnings = client.get("/api/v1/doctors/me/earnings", headers=d_h)
    assert earnings.status_code == 200
    assert float(earnings.json()["total_earnings"]) == 600.0


def test_doctor_directory_excludes_test_accounts_and_returns_unique(client: TestClient, db_session):
    d1 = _register_doctor(client, "dir_real1@example.com", "Dr. Aarav Sharma", "Cardiology")
    d2 = _register_doctor(client, "dir_test1@example.com", "Dr. E2E Verify", "Cardiology")

    prof = db_session.query(DoctorProfile).filter(DoctorProfile.user_id == d2["user"]["id"]).first()
    prof.is_test_account = True
    db_session.commit()

    listed = client.get("/api/v1/doctors").json()
    ids = [doc["user_id"] for doc in listed]
    assert d1["user"]["id"] in ids
    assert d2["user"]["id"] not in ids
    assert len(ids) == len(set(ids))

    searched = client.get("/api/v1/doctors/search", params={"specialization": "Cardio"}).json()
    search_ids = [doc["user_id"] for doc in searched]
    assert d1["user"]["id"] in search_ids
    assert d2["user"]["id"] not in search_ids
