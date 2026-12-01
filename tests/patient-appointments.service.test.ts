import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { ApiClientError } from "@/services/api/client";
import {
  createMockPatientToken,
  getMockDoctorSlots,
  MOCK_PATIENT_NUMERIC_ID,
  resetMockPatientAppointmentsState,
  setMockDoctorSlots,
} from "@/services/mock/mockPatientStore";
import { apiPatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.api.adapter";
import { mockPatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.mock.adapter";
import { patientAppointmentsService } from "@/services/patient-appointments/patient-appointments.service";
import { PATIENT_SESSION_STORAGE_KEY } from "@/services/patient-auth/patient-auth.service";
import {
  mockPatientDashboardAdapter,
  resetMockPatientDashboardState,
} from "@/services/patient-dashboard/patient-dashboard.mock.adapter";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const SAMPLE_APPOINTMENT_DTO = {
  id: 101,
  patient_id: 1,
  doctor_id: 201,
  availability_slot_id: 301,
  appointment_date: "2026-12-08",
  start_time: "10:00:00",
  end_time: "10:30:00",
  consultation_type: "VIRTUAL",
  status: "APPROVED",
  reason_for_visit: "Follow-up consultation",
  meeting_link: "https://meet.jit.si/healbytes-test-101",
  rejection_reason: null,
  reschedule_requested_date: null,
  reschedule_requested_time: null,
  patient: {
    id: 1,
    full_name: "Ananya Patel",
    email: "ananya.patient@healbytes.demo",
    phone: "+919800000201",
  },
  doctor: {
    id: 201,
    full_name: "Dr. Kavita Rao",
    email: "kavita.rao@healbytes.demo",
    phone: "+919800000301",
  },
  created_at: "2026-12-01T08:00:00.000Z",
  updated_at: "2026-12-01T08:00:00.000Z",
};

const SAMPLE_DOCTOR_DTO = {
  id: 1,
  user_id: 201,
  full_name: "Dr. Kavita Rao",
  email: "kavita.rao@healbytes.demo",
  phone: "+919800000301",
  specialization: "Allergy & Immunology",
  qualification: "MBBS, MD",
  experience_years: 11,
  consultation_fee: "750.00",
  profile_image: null,
  bio: "Respiratory and allergy specialist.",
  clinic_address: "14 CareWell Plaza, Bengaluru",
  consultation_modes: ["VIRTUAL", "IN_PERSON"],
  verification_status: "VERIFIED",
  available_slots: [
    {
      id: 302,
      date: "2027-01-10",
      start_time: "11:00:00",
      end_time: "11:30:00",
      slot_duration: 30,
      status: "AVAILABLE",
    },
  ],
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-20T00:00:00.000Z",
};

const SAMPLE_SLOT_DTO = {
  id: 302,
  doctor_id: 201,
  date: "2027-01-10",
  start_time: "11:00:00",
  end_time: "11:30:00",
  slot_duration: 30,
  status: "AVAILABLE",
  created_at: "2026-11-20T00:00:00.000Z",
};

describe("apiPatientAppointmentsAdapter", () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: new MemoryStorage(),
      sessionStorage: new MemoryStorage(),
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("lists appointments (with optional status filter) and fetches detail by ID", async () => {
    const requestedUrls: string[] = [];

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requestedUrls.push(url);
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer pat_tok"
      );

      if (url.includes("/appointments/my")) {
        return jsonResponse([SAMPLE_APPOINTMENT_DTO]);
      }
      if (url.endsWith("/appointments/101")) {
        return jsonResponse(SAMPLE_APPOINTMENT_DTO);
      }
      return jsonResponse({}, 404);
    };

    const allRes = await apiPatientAppointmentsAdapter.listAppointments(
      undefined,
      { token: "pat_tok", role: "PATIENT" }
    );
    assert.equal(allRes.data.length, 1);
    assert.equal(allRes.data[0].doctor?.fullName, "Dr. Kavita Rao");

    const filteredRes = await apiPatientAppointmentsAdapter.listAppointments(
      { status: "APPROVED" },
      { token: "pat_tok", role: "PATIENT" }
    );
    assert.equal(filteredRes.data.length, 1);
    assert.match(requestedUrls[1], /\/appointments\/my\?status=APPROVED$/);

    const detailRes = await apiPatientAppointmentsAdapter.getAppointmentById(
      101,
      { token: "pat_tok", role: "PATIENT" }
    );
    assert.equal(detailRes.data.id, 101);
    assert.equal(
      detailRes.data.meetingLink,
      "https://meet.jit.si/healbytes-test-101"
    );
  });

  it("submits cancel and both reschedule request payload shapes and preserves RESCHEDULE_REQUESTED", async () => {
    const requests: Array<{ url: string; method: string; body: unknown }> = [];

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({ url, method, body });

      if (url.endsWith("/appointments/101/cancel")) {
        return jsonResponse({
          ...SAMPLE_APPOINTMENT_DTO,
          status: "CANCELLED",
          rejection_reason: body?.reason ?? null,
        });
      }
      if (url.endsWith("/appointments/101/reschedule")) {
        return jsonResponse({
          ...SAMPLE_APPOINTMENT_DTO,
          availability_slot_id: body?.new_slot_id ?? 301,
          appointment_date: body?.new_slot_id ? "2027-01-10" : "2026-12-08",
          reschedule_requested_date:
            body?.reschedule_requested_date ?? "2027-01-10",
          reschedule_requested_time:
            body?.reschedule_requested_time ?? "11:00:00",
          status: "RESCHEDULE_REQUESTED",
        });
      }
      return jsonResponse({}, 404);
    };

    const cancelled = await apiPatientAppointmentsAdapter.cancelAppointment(
      101,
      { reason: "  Travel conflict  " },
      { token: "pat_tok", role: "PATIENT" }
    );
    assert.equal(cancelled.data.status, "CANCELLED");
    assert.equal(cancelled.data.rejectionReason, "Travel conflict");
    assert.deepEqual(requests[0].body, { reason: "Travel conflict" });

    const rescheduleBySlot =
      await apiPatientAppointmentsAdapter.rescheduleAppointment(
        101,
        { newSlotId: 302, reason: "Morning preferred" },
        { token: "pat_tok", role: "PATIENT" }
      );
    assert.equal(rescheduleBySlot.data.status, "RESCHEDULE_REQUESTED");
    assert.deepEqual(requests[1].body, {
      new_slot_id: 302,
      reason: "Morning preferred",
    });

    const rescheduleByDateTime =
      await apiPatientAppointmentsAdapter.rescheduleAppointment(
        101,
        {
          rescheduleRequestedDate: "2027-01-15",
          rescheduleRequestedTime: "14:30",
        },
        { token: "pat_tok", role: "PATIENT" }
      );
    assert.equal(rescheduleByDateTime.data.status, "RESCHEDULE_REQUESTED");
    assert.deepEqual(requests[2].body, {
      reschedule_requested_date: "2027-01-15",
      reschedule_requested_time: "14:30:00",
    });
  });

  it("maps doctor summaries and available slots and rejects malformed DTOs with 502", async () => {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/doctors/201")) {
        return jsonResponse(SAMPLE_DOCTOR_DTO);
      }
      if (url.includes("/doctors/201/available-slots")) {
        return jsonResponse([SAMPLE_SLOT_DTO]);
      }
      if (url.endsWith("/doctors/999")) {
        return jsonResponse({ id: 999, full_name: "Malformed" });
      }
      if (url.endsWith("/appointments/999")) {
        return jsonResponse({ id: 999, status: "UNKNOWN_STATUS" });
      }
      return jsonResponse({}, 404);
    };

    const docRes = await apiPatientAppointmentsAdapter.getDoctorSummary(201, {
      token: "pat_tok",
      role: "PATIENT",
    });
    assert.equal(docRes.data.specialization, "Allergy & Immunology");
    assert.equal(docRes.data.consultationFee, 750);
    assert.equal(docRes.data.clinicAddress, "14 CareWell Plaza, Bengaluru");
    assert.equal(docRes.data.availableSlots[0].doctorId, 201);

    const slotsRes =
      await apiPatientAppointmentsAdapter.getDoctorAvailableSlots(
        201,
        "2027-01-10",
        { token: "pat_tok", role: "PATIENT" }
      );
    assert.equal(slotsRes.data.length, 1);
    assert.equal(slotsRes.data[0].id, 302);

    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.getDoctorSummary(999, {
          token: "pat_tok",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );

    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.getAppointmentById(999, {
          token: "pat_tok",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );
  });

  it("refreshes once on 401 and handles 403, 404, 409, 422, 500, and network errors", async () => {
    let refreshCount = 0;
    let mode:
      | "refresh"
      | "403"
      | "404"
      | "409"
      | "422"
      | "500"
      | "network" = "refresh";

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get("Authorization");
      if (mode === "network") {
        throw new TypeError("Network unreachable");
      }
      if (mode === "refresh") {
        if (auth === "Bearer expired_tok") {
          return jsonResponse({ message: "Expired" }, 401);
        }
        assert.equal(auth, "Bearer fresh_tok");
        return jsonResponse([SAMPLE_APPOINTMENT_DTO]);
      }
      if (mode === "403") {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "FORBIDDEN",
              message: "You are not authorized to view this appointment.",
            },
          },
          403
        );
      }
      if (mode === "404") {
        return jsonResponse(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Appointment not found." },
          },
          404
        );
      }
      if (mode === "409") {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "CONFLICT",
              message: "Cannot transition appointment from PENDING to RESCHEDULED.",
            },
          },
          409
        );
      }
      if (mode === "422") {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "Request validation failed.",
              details: [
                {
                  field: "body.reason",
                  message: "String should have at most 500 characters",
                  type: "string_too_long",
                },
              ],
            },
          },
          422
        );
      }
      return jsonResponse(
        {
          success: false,
          error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "Unexpected error",
          },
        },
        500
      );
    };

    const refreshed = await apiPatientAppointmentsAdapter.listAppointments(
      undefined,
      {
        token: "expired_tok",
        role: "PATIENT",
        refreshAccessToken: async () => {
          refreshCount += 1;
          return "fresh_tok";
        },
      }
    );
    assert.equal(refreshCount, 1);
    assert.equal(refreshed.data.length, 1);

    mode = "403";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.getAppointmentById(101, {
          token: "fresh_tok",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "FORBIDDEN"
    );

    mode = "404";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.getAppointmentById(999, {
          token: "fresh_tok",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 404 &&
        err.code === "NOT_FOUND"
    );

    mode = "409";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.rescheduleAppointment(
          102,
          { newSlotId: 302 },
          { token: "fresh_tok", role: "PATIENT" }
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 409 &&
        err.code === "CONFLICT"
    );

    mode = "422";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.cancelAppointment(
          101,
          { reason: "valid" },
          { token: "fresh_tok", role: "PATIENT" }
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 422 &&
        err.details?.reason?.[0] === "String should have at most 500 characters"
    );

    mode = "500";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.listAppointments(undefined, {
          token: "fresh_tok",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 500
    );

    mode = "network";
    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.listAppointments(undefined, {
          token: "fresh_tok",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.code === "NETWORK_ERROR" &&
        err.statusCode === 0
    );
  });

  it("clears stored patient session when fallback refresh fails with 401", async () => {
    const win = (globalThis as unknown as { window: { localStorage: Storage } })
      .window;
    win.localStorage.setItem(
      PATIENT_SESSION_STORAGE_KEY,
      JSON.stringify({
        accessToken: "expired_tok",
        refreshToken: "bad_refresh",
        tokenType: "bearer",
        user: {
          id: 1,
          fullName: "Ananya Patel",
          email: "ananya.patient@healbytes.demo",
          phoneNumber: "+919800000201",
          role: "PATIENT",
          isActive: true,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
        profile: {
          id: 1,
          userId: 1,
          fullName: "Ananya Patel",
          email: "ananya.patient@healbytes.demo",
          phoneNumber: "+919800000201",
        },
      })
    );

    globalThis.fetch = async () =>
      jsonResponse({ message: "Unauthorized" }, 401);

    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.listAppointments(undefined, {
          token: "expired_tok",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 401
    );

    assert.equal(win.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY), null);
  });
});

describe("mockPatientAppointmentsAdapter, patientAppointmentsService & dashboard sync", () => {
  beforeEach(() => {
    resetMockPatientDashboardState();
    resetMockPatientAppointmentsState();
  });

  it("enforces PATIENT role and rejects doctor tokens", async () => {
    await assert.rejects(
      () =>
        patientAppointmentsService.listAppointments(undefined, {
          token: "mock_hb_patient_token_pat_demo_ananya",
          role: "DOCTOR",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );

    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.listAppointments(undefined, {
          token: "mock_hb_token_doc_demo_verified",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );

    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.listAppointments(undefined, {
          token: "",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 401
    );
  });

  it("synchronizes reschedule and cancellation mutations with dashboard snapshot and resets deterministically", async () => {
    const token = "mock_hb_patient_token_pat_demo_ananya";

    // PENDING appointment #102 cannot be rescheduled (409)
    await assert.rejects(
      () =>
        patientAppointmentsService.rescheduleAppointment(
          102,
          { newSlotId: 305 },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 409
    );

    // COMPLETED appointment #103 cannot be cancelled (409)
    await assert.rejects(
      () =>
        patientAppointmentsService.cancelAppointment(
          103,
          { reason: "Too late" },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 409
    );

    // Fetch doctor #201 summary & available slots
    const docSummary = await patientAppointmentsService.getDoctorSummary(201, {
      token,
      role: "PATIENT",
    });
    assert.equal(docSummary.data.specialization, "Allergy & Immunology");

    const availableSlots =
      await patientAppointmentsService.getDoctorAvailableSlots(201, undefined, {
        token,
        role: "PATIENT",
      });
    assert.deepEqual(
      availableSlots.data.map((s) => s.id),
      [302, 303]
    );

    // Reschedule #101 to slot #302 -> status becomes RESCHEDULE_REQUESTED, slot #301 released
    const rescheduled = await patientAppointmentsService.rescheduleAppointment(
      101,
      { newSlotId: 302 },
      { token, role: "PATIENT" }
    );
    assert.equal(rescheduled.data.status, "RESCHEDULE_REQUESTED");
    assert.equal(rescheduled.data.availabilitySlotId, 302);
    assert.equal(rescheduled.data.appointmentDate, "2026-12-06");

    const slotsAfterReschedule =
      await patientAppointmentsService.getDoctorAvailableSlots(201, undefined, {
        token,
        role: "PATIENT",
      });
    assert.deepEqual(
      slotsAfterReschedule.data.map((s) => s.id),
      [301, 303]
    );

    // Cancel #102 -> status becomes CANCELLED with reason stored
    const cancelled = await patientAppointmentsService.cancelAppointment(
      102,
      { reason: "Unable to attend" },
      { token, role: "PATIENT" }
    );
    assert.equal(cancelled.data.status, "CANCELLED");
    assert.equal(cancelled.data.rejectionReason, "Unable to attend");

    // Dashboard mock snapshot immediately reflects both mutations
    const snapshot = await mockPatientDashboardAdapter.getDashboardSnapshot({
      token,
      role: "PATIENT",
    });
    const dashAppt101 = snapshot.appointments.data?.find((a) => a.id === 101);
    const dashAppt102 = snapshot.appointments.data?.find((a) => a.id === 102);
    assert.equal(dashAppt101?.status, "RESCHEDULE_REQUESTED");
    assert.equal(dashAppt101?.appointmentDate, "2026-12-06");
    assert.equal(dashAppt102?.status, "CANCELLED");
    assert.equal(dashAppt102?.rejectionReason, "Unable to attend");

    // Reset restores initial state deterministically
    resetMockPatientDashboardState();
    const afterReset = await patientAppointmentsService.getAppointmentById(101, {
      token,
      role: "PATIENT",
    });
    assert.equal(afterReset.data.status, "APPROVED");
    assert.equal(afterReset.data.appointmentDate, "2026-12-04");
  });
});

describe("appointment booking (API & mock adapters)", () => {
  it("submits POST /appointments with exact backend payload, maps PENDING response, and refreshes once on 401", async () => {
    const requests: Array<{
      url: string;
      method: string;
      body: unknown;
      auth: string | null;
    }> = [];
    let createAttempts = 0;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const headers = new Headers(init?.headers);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({
        url,
        method,
        body,
        auth: headers.get("Authorization"),
      });

      if (url.endsWith("/appointments") && method === "POST") {
        createAttempts += 1;
        if (createAttempts === 1) {
          return jsonResponse({ detail: "Token expired" }, 401);
        }
        return jsonResponse(
          {
            ...SAMPLE_APPOINTMENT_DTO,
            id: 205,
            availability_slot_id: 302,
            status: "PENDING",
            meeting_link: null,
            reason_for_visit: "Seasonal allergy review",
          },
          201
        );
      }

      return jsonResponse({ detail: "Unexpected" }, 500);
    }) as typeof fetch;

    const created = await apiPatientAppointmentsAdapter.createAppointment(
      {
        doctorId: 201,
        availabilitySlotId: 302,
        consultationType: "VIRTUAL",
        reasonForVisit: "  Seasonal allergy review  ",
      },
      {
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken: async () => "fresh_patient_token",
      }
    );

    assert.equal(created.success, true);
    assert.equal(created.data.id, 205);
    assert.equal(created.data.status, "PENDING");
    assert.equal(created.data.reasonForVisit, "Seasonal allergy review");
    assert.equal(requests.length, 2);
    assert.equal(requests[0].auth, "Bearer expired_token");
    assert.equal(requests[1].auth, "Bearer fresh_patient_token");
    assert.deepEqual(requests[1].body, {
      doctor_id: 201,
      availability_slot_id: 302,
      consultation_type: "VIRTUAL",
      reason_for_visit: "Seasonal allergy review",
    });
  });

  it("preserves backend 400, 404, 409, and 422 errors and rejects malformed 201 booking responses", async () => {
    for (const status of [400, 404, 409, 422] as const) {
      globalThis.fetch = (async () =>
        jsonResponse({ detail: `Backend error ${status}` }, status)) as typeof fetch;

      await assert.rejects(
        () =>
          apiPatientAppointmentsAdapter.createAppointment(
            {
              doctorId: 201,
              availabilitySlotId: 302,
              consultationType: "VIRTUAL",
            },
            { token: "valid_token", role: "PATIENT" }
          ),
        (err: unknown) =>
          err instanceof ApiClientError &&
          err.statusCode === status &&
          err.message === `Backend error ${status}`
      );
    }

    globalThis.fetch = (async () =>
      jsonResponse({ id: 999, status: "PENDING" }, 201)) as typeof fetch;

    await assert.rejects(
      () =>
        apiPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 302,
            consultationType: "VIRTUAL",
          },
          { token: "valid_token", role: "PATIENT" }
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.code === "INVALID_APPOINTMENT_RESPONSE"
    );
  });

  it("rejects unauthenticated and non-PATIENT booking attempts", async () => {
    await assert.rejects(
      () =>
        patientAppointmentsService.createAppointment({
          doctorId: 201,
          availabilitySlotId: 302,
          consultationType: "VIRTUAL",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 401
    );

    await assert.rejects(
      () =>
        patientAppointmentsService.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 302,
            consultationType: "VIRTUAL",
          },
          { token: "mock_hb_token_doc_1", role: "DOCTOR" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 403
    );

    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 302,
            consultationType: "VIRTUAL",
          },
          { token: "mock_hb_token_doc_1" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 403
    );
  });

  it("creates PENDING appointment in mock mode, transitions slot AVAILABLE -> REQUESTED, and syncs dashboard", async () => {
    const token = createMockPatientToken(MOCK_PATIENT_NUMERIC_ID);

    const created = await patientAppointmentsService.createAppointment(
      {
        doctorId: 201,
        availabilitySlotId: 302,
        consultationType: "VIRTUAL",
        reasonForVisit: "Allergy follow-up",
      },
      { token, role: "PATIENT" }
    );

    assert.equal(created.success, true);
    assert.equal(created.data.status, "PENDING");
    assert.equal(created.data.doctorId, 201);
    assert.equal(created.data.availabilitySlotId, 302);
    assert.equal(created.data.reasonForVisit, "Allergy follow-up");

    const slot302 = getMockDoctorSlots().find((s) => s.id === 302);
    assert.equal(slot302?.status, "REQUESTED");

    const listed = await patientAppointmentsService.listAppointments(
      undefined,
      { token, role: "PATIENT" }
    );
    assert.ok(listed.data.some((a) => a.id === created.data.id));

    const snapshot = await mockPatientDashboardAdapter.getDashboardSnapshot({
      token,
      role: "PATIENT",
    });
    const dashBooking = snapshot.appointments.data?.find(
      (a) => a.id === created.data.id
    );
    assert.equal(dashBooking?.status, "PENDING");
    assert.equal(dashBooking?.availabilitySlotId, 302);
  });

  it("rejects wrong doctor/slot ownership, unsupported mode, past slot, unavailable slot, and duplicate active booking in mock mode", async () => {
    const token = createMockPatientToken(MOCK_PATIENT_NUMERIC_ID);

    // Wrong doctor/slot ownership (slot 305 belongs to doctor 202, not 201)
    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 305,
            consultationType: "VIRTUAL",
          },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 404
    );

    // Unsupported consultation mode (client-side 422 for invalid enum)
    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 302,
            consultationType: "HOME_VISIT" as unknown as "VIRTUAL",
          },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );

    // Duplicate active booking on slot 304 (patient already has PENDING #102 on slot 304)
    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 202,
            availabilitySlotId: 304,
            consultationType: "IN_PERSON",
          },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 409
    );

    // Already booked slot without active booking for patient (slot 999 -> BOOKED)
    const slotsWithBookedAndPast = [
      ...getMockDoctorSlots(),
      {
        id: 998,
        doctorId: 201,
        date: "2020-01-10",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "AVAILABLE" as const,
        createdAt: "2020-01-01T00:00:00.000Z",
      },
      {
        id: 999,
        doctorId: 201,
        date: "2026-12-20",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "BOOKED" as const,
        createdAt: "2026-11-01T00:00:00.000Z",
      },
    ];
    setMockDoctorSlots(slotsWithBookedAndPast);

    // Past slot -> 400
    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 998,
            consultationType: "VIRTUAL",
          },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 400
    );

    // Already booked slot -> 409
    await assert.rejects(
      () =>
        mockPatientAppointmentsAdapter.createAppointment(
          {
            doctorId: 201,
            availabilitySlotId: 999,
            consultationType: "VIRTUAL",
          },
          { token, role: "PATIENT" }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 409
    );
  });
});
