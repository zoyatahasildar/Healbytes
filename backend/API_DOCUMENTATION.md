# HealBytes Backend – API Documentation & Frontend Integration Guide

Base URL (local development): `http://localhost:8000`  
API v1 Prefix: `/api/v1`  
Interactive Swagger UI: `http://localhost:8000/docs`  
ReDoc: `http://localhost:8000/redoc`

---

## 1. Authentication & Headers

Protected endpoints require a Bearer JWT token:

```http
Authorization: Bearer <access_token>
```

Tokens are returned by `/api/v1/auth/register/patient`, `/api/v1/auth/register/doctor`, `/api/v1/auth/login`, and `/api/v1/auth/refresh`.

## 2. Consistent Error Response Format

All error responses (`400`, `401`, `403`, `404`, `409`, `422`, `500`) follow:

```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Selected slot is no longer available.",
    "details": null
  }
}
```

For `422` validation errors, `details` contains an array of `{ "field", "message", "type" }`.

## 3. Roles

- `PATIENT`: Can browse doctors, manage own profile, request/cancel/reschedule appointments, upload medical records, view own prescriptions, pay for approved appointments, chat with doctors, and view own notifications.
- `DOCTOR`: Can manage doctor profile & availability slots, approve/reject/complete/reschedule appointments, view authorized patients' profiles/records, issue prescriptions, view earnings, chat with patients, and view own notifications.

---

## 4. Health

### `GET /health`
- **Auth:** None | **Role:** Public
- **Response `200`:**
```json
{
  "status": "healthy",
  "app": "HealBytes API",
  "environment": "development",
  "database": "connected"
}
```

---

## 5. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register/patient`
- **Auth:** None | **Role:** Public
- **Request Body:**
```json
{
  "full_name": "Ananya Patel",
  "email": "ananya@example.com",
  "phone": "+919800000201",
  "password": "Password123",
  "date_of_birth": "1995-05-14",
  "gender": "Female",
  "blood_group": "O+",
  "address": "12 Green Park, Bengaluru",
  "emergency_contact": "+919800000901"
}
```
- **Response `201`:** `{ "access_token", "refresh_token", "token_type": "bearer", "expires_in", "user": { ... } }`
- **Errors:** `409` (email exists), `422` (weak password / validation)

### `POST /api/v1/auth/register/doctor`
- **Auth:** None | **Role:** Public
- **Request Body:**
```json
{
  "full_name": "Aarav Sharma",
  "email": "dr.sharma@example.com",
  "phone": "+919800000101",
  "password": "Password123",
  "specialization": "Cardiology",
  "qualification": "MD, DM",
  "experience_years": 12,
  "consultation_fee": 800.00,
  "bio": "Senior cardiologist",
  "clinic_address": "101 HeartCare Plaza",
  "consultation_modes": ["IN_PERSON", "VIRTUAL"]
}
```
- **Response `201`:** `TokenResponse`
- **Errors:** `409`, `422`

### `POST /api/v1/auth/login`
- **Auth:** None | **Role:** Public
- **Request Body:** `{ "email": "...", "password": "..." }`
- **Response `200`:** `TokenResponse`
- **Errors:** `401` (invalid credentials)

### `GET /api/v1/auth/me`
- **Auth:** Bearer | **Role:** `PATIENT` or `DOCTOR`
- **Response `200`:** `UserResponse` (never includes `hashed_password`)
- **Errors:** `401`

### `POST /api/v1/auth/refresh`
- **Auth:** None | **Role:** Public (requires valid refresh token)
- **Request Body:** `{ "refresh_token": "..." }`
- **Response `200`:** `TokenResponse`
- **Errors:** `401`

### `POST /api/v1/auth/logout`
- **Auth:** Bearer | **Role:** `PATIENT` or `DOCTOR`
- **Response `200`:** `{ "success": true, "message": "Logged out successfully. Discard client tokens.", "data": null }`

---

## 6. Doctors (`/api/v1/doctors`)

### `GET /api/v1/doctors`
- **Auth:** None | **Query:** `skip`, `limit`
- **Response `200`:** `DoctorProfileResponse[]`

### `GET /api/v1/doctors/search`
- **Auth:** None | **Query:** `name`, `specialization`, `min_fee`, `max_fee`, `consultation_mode`, `available_date` (`YYYY-MM-DD`)
- **Response `200`:** `DoctorProfileResponse[]`

### `GET /api/v1/doctors/{doctor_id}`
- **Auth:** None
- **Response `200`:** `DoctorProfileResponse` (with upcoming `available_slots`)
- **Errors:** `404`

### `GET /api/v1/doctors/me/profile`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Response `200`:** `DoctorProfileResponse`
- **Errors:** `401`, `403`, `404`

### `PUT /api/v1/doctors/me/profile`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Request Body:** Any subset of `full_name`, `phone`, `specialization`, `qualification`, `experience_years`, `consultation_fee`, `profile_image`, `bio`, `clinic_address`, `consultation_modes`
- **Response `200`:** `DoctorProfileResponse`
- **Errors:** `401`, `403`, `422`

---

## 7. Patients (`/api/v1/patients`)

### `GET /api/v1/patients/me/profile`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Response `200`:** `PatientProfileResponse`

### `PUT /api/v1/patients/me/profile`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Request Body:** Any subset of `full_name`, `phone`, `date_of_birth`, `gender`, `blood_group`, `address`, `emergency_contact`, `medical_notes`
- **Response `200`:** `PatientProfileResponse`

### `GET /api/v1/patients/me/appointments`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Response `200`:** `AppointmentResponse[]`

### `GET /api/v1/patients/me/medical-records`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Response `200`:** `MedicalRecordResponse[]`

### `GET /api/v1/patients/me/prescriptions`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Response `200`:** `PrescriptionResponse[]`

### `GET /api/v1/patients/{patient_id}`
- **Auth:** Bearer | **Role:** `PATIENT` (own ID only) or `DOCTOR` (only if an appointment exists with this patient)
- **Response `200`:** `PatientProfileResponse`
- **Errors:** `401`, `403`, `404`

---

## 8. Doctor Availability

### `POST /api/v1/doctors/me/availability`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Request Body:** `{ "date": "2026-12-05", "start_time": "10:00:00", "end_time": "10:30:00", "slot_duration": 30 }`
- **Response `201`:** `AvailabilitySlotResponse`
- **Errors:** `400` (past date/invalid time), `409` (overlapping slot)

### `GET /api/v1/doctors/me/availability`
- **Auth:** Bearer | **Role:** `DOCTOR` | **Query:** `slot_date`
- **Response `200`:** `AvailabilitySlotResponse[]`

### `PUT /api/v1/doctors/me/availability/{slot_id}`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Response `200`:** `AvailabilitySlotResponse`
- **Errors:** `400`, `403`, `404`, `409`

### `DELETE /api/v1/doctors/me/availability/{slot_id}`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Response `200`:** `MessageResponse`
- **Errors:** `403`, `404`, `409`

### `GET /api/v1/doctors/{doctor_id}/available-slots`
- **Auth:** None | **Query:** `slot_date`
- **Response `200`:** `AvailabilitySlotResponse[]`

---

## 9. Appointments

### `POST /api/v1/appointments`
- **Auth:** Bearer | **Role:** `PATIENT`
- **Request Body:**
```json
{
  "doctor_id": 1,
  "availability_slot_id": 5,
  "consultation_type": "VIRTUAL",
  "reason_for_visit": "Follow-up consultation"
}
```
- **Response `201`:** `AppointmentResponse` (status: `PENDING`)
- **Errors:** `400`, `404`, `409` (slot already requested/booked)

### `GET /api/v1/appointments/my`
- **Auth:** Bearer | **Role:** `PATIENT` | **Query:** `status`

### `GET /api/v1/doctors/me/appointments`
- **Auth:** Bearer | **Role:** `DOCTOR` | **Query:** `status`, `consultation_type`

### `GET /api/v1/doctors/me/appointments/pending`
- **Auth:** Bearer | **Role:** `DOCTOR`

### `GET /api/v1/appointments/{appointment_id}`
- **Auth:** Bearer | **Role:** Participant `PATIENT` or `DOCTOR`

### `POST /api/v1/appointments/{appointment_id}/approve`
- **Auth:** Bearer | **Role:** `DOCTOR` (auto-generates `meeting_link` for `VIRTUAL` consultations)

### `POST /api/v1/appointments/{appointment_id}/reject`
- **Auth:** Bearer | **Role:** `DOCTOR`
- **Request Body:** `{ "rejection_reason": "Unavailable at that hour" }`

### `POST /api/v1/appointments/{appointment_id}/cancel`
- **Auth:** Bearer | **Role:** Participant `PATIENT` or `DOCTOR`
- **Request Body:** `{ "reason": "Schedule conflict" }`

### `POST /api/v1/appointments/{appointment_id}/reschedule`
- **Auth:** Bearer | **Role:** Participant `PATIENT` or `DOCTOR`
- **Request Body:** `{ "new_slot_id": 8 }` or `{ "reschedule_requested_date": "2026-12-06", "reschedule_requested_time": "11:00:00" }`

### `POST /api/v1/appointments/{appointment_id}/complete`
- **Auth:** Bearer | **Role:** `DOCTOR`

---

## 10. Notifications (`/api/v1/notifications`)

- `GET /api/v1/notifications` (Bearer)
- `GET /api/v1/notifications/unread` (Bearer)
- `PATCH /api/v1/notifications/{notification_id}/read` (Bearer)
- `PATCH /api/v1/notifications/read-all` (Bearer)
- `DELETE /api/v1/notifications/{notification_id}` (Bearer)

---

## 11. Messages & WebSocket Chat

- `POST /api/v1/messages` (Bearer) — `{ "receiver_id", "content", "appointment_id"?, "message_type": "TEXT"|"FILE", "attachment_url"? }`
- `GET /api/v1/messages/conversations` (Bearer)
- `GET /api/v1/messages/conversations/{conversation_id}` (Bearer)
- `GET /api/v1/messages/conversations/{conversation_id}/messages` (Bearer)
- `PATCH /api/v1/messages/{message_id}/read` (Bearer)
- `WS /api/v1/ws/chat/{conversation_id}?token=<access_token>`

---

## 12. Files & Medical Records

- `POST /api/v1/files/upload` (Bearer, `multipart/form-data`: `file`, optional `appointment_id`) — PDF/PNG/JPG/WEBP up to `MAX_FILE_SIZE_MB`
- `GET /api/v1/files/{file_id}` (Bearer, authorized owner/appointment participant/doctor)
- `DELETE /api/v1/files/{file_id}` (Bearer, uploader only)
- `POST /api/v1/medical-records` (Bearer)
- `GET /api/v1/medical-records/my` (Bearer, `PATIENT`)
- `GET /api/v1/medical-records/{record_id}` (Bearer, patient owner or authorized doctor)

---

## 13. Prescriptions

- `POST /api/v1/prescriptions` (Bearer, `DOCTOR`)
- `GET /api/v1/prescriptions/my` (Bearer, `PATIENT`)
- `GET /api/v1/doctors/me/prescriptions` (Bearer, `DOCTOR`)
- `GET /api/v1/prescriptions/{prescription_id}` (Bearer, patient or prescribing doctor)
- `GET /api/v1/prescriptions/{prescription_id}/pdf` (Bearer, returns downloadable PDF)

---

## 14. Payments (Razorpay Test Mode)

- `POST /api/v1/payments/create-order` (Bearer, `PATIENT`) — `{ "appointment_id": 1, "currency": "INR" }`
- `POST /api/v1/payments/verify` (Bearer, `PATIENT`) — `{ "appointment_id", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature", "payment_method"? }`
- `POST /api/v1/payments/webhook` (`X-Razorpay-Signature` header)
- `GET /api/v1/payments/my` (Bearer, `PATIENT`)
- `GET /api/v1/doctors/me/payments` (Bearer, `DOCTOR`)
- `GET /api/v1/doctors/me/earnings` (Bearer, `DOCTOR`)
