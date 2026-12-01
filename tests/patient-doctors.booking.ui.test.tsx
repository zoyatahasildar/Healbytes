import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildDoctorBookingLoginRedirectUrl,
  classifyBookingSubmissionError,
  DoctorProfileBookingWorkspace,
  fetchDoctorSlotsForDate,
  partitionSlotsForDate,
  reconcileSelectedSlotId,
  submitDoctorBookingRequest,
  validateDoctorBookingForm,
} from "@/components/patient";
import { resolveSafePatientRedirect } from "@/constants";
import {
  AuthContext,
  type AuthContextValue,
  PatientAuthContext,
  type PatientAuthContextValue,
} from "@/context";
import { toDoctorDirectoryItem } from "@/lib/patient-doctors.helpers";
import {
  ApiClientError,
  patientAppointmentsService,
  patientDashboardService,
  patientDoctorsService,
} from "@/services";
import {
  createMockPatientToken,
  getMockDoctorSlots,
  MOCK_PATIENT_NUMERIC_ID,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import { apiPatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.api.adapter";
import type { PatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.adapter";
import type {
  DoctorProfile,
  PatientAppointment,
  PatientAppointmentCreateRequest,
  PatientDoctorAvailableSlot,
  PatientDoctorDirectoryItem,
  PatientDoctorSummary,
  PatientProfile,
} from "@/types";

const SAMPLE_PATIENT_PROFILE: PatientProfile = {
  id: 1,
  userId: MOCK_PATIENT_NUMERIC_ID,
  fullName: "Ananya Patel",
  email: "ananya.patient@healbytes.demo",
  phoneNumber: "+919800000201",
  dateOfBirth: "1995-05-14",
  gender: "Female",
  bloodGroup: "O+",
  address: "12 Green Park, Bengaluru",
  emergencyContact: "+919800000901",
};

function makePatientAuthContext(
  overrides: Partial<PatientAuthContextValue> = {}
): PatientAuthContextValue {
  return {
    patient: null,
    user: null,
    profile: null,
    accessToken: null,
    isAuthenticated: false,
    isLoading: false,
    login: async () => {
      throw new Error("unused");
    },
    register: async () => {
      throw new Error("unused");
    },
    logout: async () => {},
    refreshProfile: async () => null,
    syncPatientProfile: () => {},
    ...overrides,
  };
}

function makeAuthenticatedPatientContext(
  token = createMockPatientToken(MOCK_PATIENT_NUMERIC_ID)
): PatientAuthContextValue {
  return makePatientAuthContext({
    patient: SAMPLE_PATIENT_PROFILE,
    user: {
      id: MOCK_PATIENT_NUMERIC_ID,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phoneNumber: "+919800000201",
      role: "PATIENT",
      isActive: true,
      createdAt: "2026-11-30T00:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
    },
    profile: SAMPLE_PATIENT_PROFILE,
    accessToken: token,
    isAuthenticated: true,
    isLoading: false,
  });
}

const SAMPLE_DOCTOR_AUTH_PROFILE: DoctorProfile = {
  id: "doc_1",
  fullName: "Dr. Rohan Mehta",
  email: "rohan.doctor@healbytes.demo",
  phoneNumber: "+919811112222",
  specialization: "Cardiology",
  qualifications: "MBBS, DM Cardiology",
  yearsOfExperience: 14,
  consultationFee: 1200,
  bio: "Senior cardiologist",
  isAvailable: true,
  isVerified: true,
  isProfileComplete: true,
};

function makeDoctorAuthContext(isAuthenticated = true): AuthContextValue {
  return {
    doctor: isAuthenticated ? SAMPLE_DOCTOR_AUTH_PROFILE : null,
    token: isAuthenticated ? "doc_token_123" : null,
    isAuthenticated,
    isLoading: false,
    requiresProfileSetup: false,
    login: async () => {
      throw new Error("unused");
    },
    register: async () => {
      throw new Error("unused");
    },
    forgotPassword: async () => {
      throw new Error("unused");
    },
    completeProfileSetup: async () => {
      throw new Error("unused");
    },
    syncDoctorProfile: () => {},
    logout: async () => {},
  };
}

function makeDoctorSummary(
  overrides: Partial<PatientDoctorSummary> = {}
): PatientDoctorSummary {
  return {
    id: 9001, // Distinct DoctorProfile.id so tests verify userId (201) is sent
    userId: 201,
    fullName: "Dr. Kavita Rao",
    email: "private.kavita.rao@healbytes.demo",
    phone: "+919800000301",
    specialization: "Allergy & Immunology",
    qualification: "MBBS, MD (Immunology)",
    experienceYears: 12,
    consultationFee: 850,
    profileImage: null,
    bio: "Board-certified specialist.",
    clinicAddress: "14 Indiranagar, Bengaluru",
    consultationModes: ["IN_PERSON", "VIRTUAL"],
    verificationStatus: "VERIFIED",
    availableSlots: [
      {
        id: 301,
        doctorId: 201,
        date: "2026-12-10",
        startTime: "10:00:00",
        endTime: "10:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 302,
        doctorId: 201,
        date: "2026-12-10",
        startTime: "11:00:00",
        endTime: "11:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeDoctorDirectoryItem(
  overrides: Partial<PatientDoctorSummary> = {}
): PatientDoctorDirectoryItem {
  return toDoctorDirectoryItem(makeDoctorSummary(overrides));
}

function makePendingAppointment(
  overrides: Partial<PatientAppointment> = {}
): PatientAppointment {
  return {
    id: 501,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 201,
    availabilitySlotId: 301,
    appointmentDate: "2026-12-10",
    startTime: "10:00:00",
    endTime: "10:30:00",
    consultationType: "VIRTUAL",
    status: "PENDING",
    reasonForVisit: "Seasonal allergy checkup",
    meetingLink: null,
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: MOCK_PATIENT_NUMERIC_ID,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 201,
      fullName: "Dr. Kavita Rao",
      email: "",
      phone: "",
    },
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  resetMockPatientAppointmentsState();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetMockPatientAppointmentsState();
});

describe("Phase 8E — Authentication & role access for booking", () => {
  it("redirects unauthenticated users to /patient/login?redirect=/doctors/[doctorId] and preserves route", () => {
    const loginUrl = buildDoctorBookingLoginRedirectUrl(201);
    assert.equal(loginUrl, "/patient/login?redirect=%2Fdoctors%2F201");
    assert.equal(resolveSafePatientRedirect("/doctors/201"), "/doctors/201");

    const doctor = makeDoctorSummary();
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          referenceNow="2026-12-01T08:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(
      html,
      /href="\/patient\/login\?redirect=%2Fdoctors%2F201"/
    );
    assert.match(html, /Sign In as Patient to Book/);
    assert.doesNotMatch(html, /aria-label="Appointment booking form"/);
  });

  it("returns unauthenticated redirect outcome when submitDoctorBookingRequest is called without a patient session", async () => {
    const doctor = makeDoctorDirectoryItem();
    const slot = doctor.availableSlots[0]!;
    let called = false;

    const result = await submitDoctorBookingRequest({
      doctor,
      slot,
      consultationType: "VIRTUAL",
      auth: {
        isAuthenticated: false,
        isLoading: false,
        role: null,
        hasProfile: false,
        accessToken: null,
      },
      appointmentsService: {
        ...patientAppointmentsService,
        createAppointment: async () => {
          called = true;
          throw new Error("should not be called");
        },
      },
    });

    assert.equal(called, false);
    assert.deepEqual(result, {
      status: "unauthenticated",
      redirectUrl: "/patient/login?redirect=%2Fdoctors%2F201",
    });
  });

  it("blocks DOCTOR role from booking and hides patient booking controls for non-patient users", async () => {
    const doctor = makeDoctorDirectoryItem();
    const slot = doctor.availableSlots[0]!;
    let called = false;

    await assert.rejects(
      () =>
        submitDoctorBookingRequest({
          doctor,
          slot,
          consultationType: "VIRTUAL",
          auth: {
            isAuthenticated: true,
            isLoading: false,
            role: "DOCTOR",
            isActive: true,
            hasProfile: true,
            accessToken: "mock_hb_token_doc_1",
          },
          appointmentsService: {
            ...patientAppointmentsService,
            createAppointment: async () => {
              called = true;
              throw new Error("should not be called");
            },
          },
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );
    assert.equal(called, false);

    const html = renderToStaticMarkup(
      <AuthContext.Provider value={makeDoctorAuthContext(true)}>
        <PatientAuthContext.Provider value={makePatientAuthContext()}>
          <DoctorProfileBookingWorkspace
            doctorIdParam="201"
            initialDoctor={doctor}
            referenceNow="2026-12-01T08:00:00"
          />
        </PatientAuthContext.Provider>
      </AuthContext.Provider>
    );

    assert.match(html, /Viewing Public Doctor Profile/);
    assert.doesNotMatch(html, /aria-label="Appointment booking form"/);
    assert.doesNotMatch(html, /Submit Appointment Request/);
    assert.doesNotMatch(html, /Sign In as Patient to Book/);
  });

  it("allows authenticated PATIENT to submit and retries once on 401 via refreshAccessToken", async () => {
    const doctor = makeDoctorDirectoryItem();
    const slot = doctor.availableSlots[0]!;
    let fetchCalls = 0;
    let refreshCalls = 0;

    globalThis.fetch = (async (_input, init) => {
      fetchCalls += 1;
      const authHeader = new Headers(init?.headers).get("Authorization");
      if (fetchCalls === 1) {
        assert.equal(authHeader, "Bearer expired-token");
        return new Response(JSON.stringify({ detail: "Token expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      assert.equal(authHeader, "Bearer fresh-token");
      return new Response(
        JSON.stringify({
          id: 501,
          patient_id: MOCK_PATIENT_NUMERIC_ID,
          doctor_id: 201,
          availability_slot_id: 301,
          appointment_date: "2026-12-10",
          start_time: "10:00:00",
          end_time: "10:30:00",
          consultation_type: "VIRTUAL",
          status: "PENDING",
          reason_for_visit: "Follow-up",
          meeting_link: null,
          rejection_reason: null,
          reschedule_requested_date: null,
          reschedule_requested_time: null,
          patient: null,
          doctor: null,
          created_at: "2026-12-01T12:00:00.000Z",
          updated_at: "2026-12-01T12:00:00.000Z",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const result = await submitDoctorBookingRequest({
      doctor,
      slot,
      consultationType: "VIRTUAL",
      reasonForVisit: "Follow-up",
      auth: {
        isAuthenticated: true,
        isLoading: false,
        role: "PATIENT",
        isActive: true,
        hasProfile: true,
        accessToken: "expired-token",
        refreshAccessToken: async () => {
          refreshCalls += 1;
          return "fresh-token";
        },
      },
      appointmentsService: apiPatientAppointmentsAdapter,
    });

    assert.equal(fetchCalls, 2);
    assert.equal(refreshCalls, 1);
    assert.equal(result.status, "success");
    if (result.status === "success") {
      assert.equal(result.appointment.id, 501);
      assert.equal(result.appointment.status, "PENDING");
    }
  });
});

describe("Phase 8E — Booking form validation, review state & confirmation", () => {
  it("validates consultation mode, date, slot, and reason length (max 1000 chars)", () => {
    const doctor = makeDoctorDirectoryItem({
      consultationModes: ["IN_PERSON"],
    });
    const validSlot = doctor.availableSlots[0]!;

    // Missing mode & slot
    const missing = validateDoctorBookingForm({
      doctor,
      selectedMode: null,
      selectedDate: "2026-12-10",
      selectedSlot: null,
      reasonForVisit: "",
      referenceNow: "2026-12-01T08:00:00",
    });
    assert.equal(missing.valid, false);
    assert.match(missing.modeError ?? "", /select a consultation mode/i);
    assert.match(missing.slotError ?? "", /select an available time slot/i);

    // Unsupported mode
    const unsupported = validateDoctorBookingForm({
      doctor,
      selectedMode: "VIRTUAL",
      selectedDate: "2026-12-10",
      selectedSlot: validSlot,
      reasonForVisit: "",
      referenceNow: "2026-12-01T08:00:00",
    });
    assert.equal(unsupported.valid, false);
    assert.match(unsupported.modeError ?? "", /does not support VIRTUAL/i);

    // Past or unavailable slot
    const pastSlot: PatientDoctorAvailableSlot = {
      ...validSlot,
      date: "2026-12-01",
      startTime: "07:00:00",
      endTime: "07:30:00",
    };
    const pastResult = validateDoctorBookingForm({
      doctor,
      selectedMode: "IN_PERSON",
      selectedDate: "2026-12-01",
      selectedSlot: pastSlot,
      reasonForVisit: "",
      referenceNow: "2026-12-01T08:00:00",
    });
    assert.equal(pastResult.valid, false);
    assert.match(pastResult.slotError ?? "", /in the past/i);

    // Reason > 1000 chars
    const tooLong = validateDoctorBookingForm({
      doctor,
      selectedMode: "IN_PERSON",
      selectedDate: "2026-12-10",
      selectedSlot: validSlot,
      reasonForVisit: "a".repeat(1001),
      referenceNow: "2026-12-01T08:00:00",
    });
    assert.equal(tooLong.valid, false);
    assert.match(tooLong.reasonError ?? "", /1000 characters/i);

    // Valid with exactly 1000 chars
    const valid = validateDoctorBookingForm({
      doctor,
      selectedMode: "IN_PERSON",
      selectedDate: "2026-12-10",
      selectedSlot: validSlot,
      reasonForVisit: "a".repeat(1000),
      referenceNow: "2026-12-01T08:00:00",
    });
    assert.equal(valid.valid, true);
  });

  it("renders booking form, review summary with PENDING notice, and explicit confirmation checkbox", () => {
    const doctor = makeDoctorSummary();

    const formHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSelectedDate="2026-12-10"
          initialSelectedSlotId={301}
          initialSelectedMode="VIRTUAL"
          initialReasonForVisit="Recurring migraine"
          referenceNow="2026-12-01T08:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(formHtml, /aria-label="Appointment booking form"/);
    assert.match(formHtml, /Reason for Visit \(Optional\)/);
    assert.match(formHtml, /Review Appointment Request/);

    const reviewHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSelectedDate="2026-12-10"
          initialSelectedSlotId={301}
          initialSelectedMode="VIRTUAL"
          initialReasonForVisit="Recurring migraine"
          initialIsReviewStep={true}
          referenceNow="2026-12-01T08:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(reviewHtml, /Review Appointment Request/);
    assert.match(reviewHtml, /Dr\. Kavita Rao/);
    assert.match(reviewHtml, /Virtual/);
    assert.match(reviewHtml, /10:00 AM/);
    assert.match(reviewHtml, /Recurring migraine/);
    assert.match(reviewHtml, /PENDING/);
    assert.match(reviewHtml, /awaits doctor approval/);
    assert.match(reviewHtml, /I confirm these booking details/);
    assert.match(reviewHtml, /Submit Appointment Request/);
  });
});

describe("Phase 8E — Booking API payload, success & error handling", () => {
  it("submits exact backend payload using doctor.userId (never DoctorProfile.id)", async () => {
    const doctor = makeDoctorDirectoryItem({ id: 9001, userId: 201 });
    const slot = doctor.availableSlots[0]!;
    let capturedPayload: PatientAppointmentCreateRequest | null = null;

    const spyService: PatientAppointmentsAdapter = {
      ...patientAppointmentsService,
      createAppointment: async (payload) => {
        capturedPayload = payload;
        return {
          success: true,
          data: makePendingAppointment(),
        };
      },
    };

    const result = await submitDoctorBookingRequest({
      doctor,
      slot,
      consultationType: "VIRTUAL",
      reasonForVisit: "  Seasonal allergy checkup  ",
      auth: {
        isAuthenticated: true,
        isLoading: false,
        role: "PATIENT",
        isActive: true,
        hasProfile: true,
        accessToken: "pat_token_1",
      },
      appointmentsService: spyService,
    });

    const recordedPayload =
      capturedPayload as PatientAppointmentCreateRequest | null;
    assert.deepEqual(recordedPayload, {
      doctorId: 201,
      availabilitySlotId: 301,
      consultationType: "VIRTUAL",
      reasonForVisit: "Seasonal allergy checkup",
    });
    assert.notEqual(recordedPayload?.doctorId, 9001);
    assert.equal(result.status, "success");
  });

  it("rejects malformed 201 responses with 502 and never shows false success", async () => {
    const doctor = makeDoctorDirectoryItem();
    const slot = doctor.availableSlots[0]!;

    const malformedService: PatientAppointmentsAdapter = {
      ...patientAppointmentsService,
      createAppointment: async () => ({
        success: true,
        data: { ...makePendingAppointment(), id: 0 },
      }),
    };

    await assert.rejects(
      () =>
        submitDoctorBookingRequest({
          doctor,
          slot,
          consultationType: "VIRTUAL",
          auth: {
            isAuthenticated: true,
            isLoading: false,
            role: "PATIENT",
            isActive: true,
            hasProfile: true,
            accessToken: "pat_token_1",
          },
          appointmentsService: malformedService,
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );
  });

  it("maps 400, 401, 403, 404, 409, 422, and 502 errors to accurate UI outcomes", () => {
    const e400 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Past slot", statusCode: 400 }, 400)
    );
    assert.equal(e400.statusCode, 400);
    assert.equal(e400.shouldRefreshAvailability, true);

    const e401 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Unauthorized", statusCode: 401 }, 401)
    );
    assert.equal(e401.statusCode, 401);
    assert.equal(e401.shouldRedirectToLogin, true);

    const e403 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Forbidden", statusCode: 403 }, 403)
    );
    assert.equal(e403.statusCode, 403);
    assert.match(e403.title, /Patient authorization required/);

    const e404 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Not found", statusCode: 404 }, 404)
    );
    assert.equal(e404.statusCode, 404);
    assert.equal(e404.shouldRefreshAvailability, true);
    assert.equal(e404.shouldClearSelectedSlot, true);

    const e409 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Slot taken", statusCode: 409 }, 409)
    );
    assert.equal(e409.statusCode, 409);
    assert.equal(e409.shouldRefreshAvailability, true);
    assert.equal(e409.shouldClearSelectedSlot, true);

    const e422 = classifyBookingSubmissionError(
      new ApiClientError(
        {
          message: "Validation failed",
          statusCode: 422,
          details: {
            reason_for_visit: ["Must be at most 1000 characters."],
          },
        },
        422
      )
    );
    assert.equal(e422.statusCode, 422);
    assert.equal(
      e422.fieldErrors.reasonForVisit,
      "Must be at most 1000 characters."
    );

    const e502 = classifyBookingSubmissionError(
      new ApiClientError({ message: "Bad gateway", statusCode: 502 }, 502)
    );
    assert.equal(e502.statusCode, 502);
    assert.match(e502.title, /Unexpected server response/);
  });

  it("renders booking success confirmation with PENDING status and /patient/appointments link", () => {
    const doctor = makeDoctorSummary();
    const successAppt = makePendingAppointment();

    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSelectedDate="2026-12-10"
          initialBookingSuccess={successAppt}
          referenceNow="2026-12-01T08:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Appointment Request Submitted/);
    assert.match(html, /#501/);
    assert.match(html, /Dr\. Kavita Rao/);
    assert.match(html, /Virtual/);
    assert.match(html, /10:00 AM/);
    assert.match(html, /PENDING/);
    assert.match(html, /awaits doctor approval/);
    assert.match(html, /href="\/patient\/appointments"/);
    assert.doesNotMatch(html, /APPROVED/);
  });
});

describe("Phase 8E — Availability reconciliation & shared mock state sync", () => {
  it("clears stale selected slot while keeping other valid slots selectable", () => {
    const refreshedSlots: PatientDoctorAvailableSlot[] = [
      {
        id: 301,
        doctorId: 201,
        date: "2026-12-10",
        startTime: "10:00:00",
        endTime: "10:30:00",
        slotDuration: 30,
        status: "REQUESTED",
        createdAt: null,
      },
      {
        id: 302,
        doctorId: 201,
        date: "2026-12-10",
        startTime: "11:00:00",
        endTime: "11:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
    ];

    assert.equal(
      reconcileSelectedSlotId(301, refreshedSlots, "2026-12-10"),
      null
    );
    assert.equal(
      reconcileSelectedSlotId(302, refreshedSlots, "2026-12-10"),
      302
    );

    const partitioned = partitionSlotsForDate(refreshedSlots, "2026-12-10");
    assert.equal(partitioned.selectableSlots.length, 1);
    assert.equal(partitioned.selectableSlots[0]?.id, 302);
  });

  it("ignores aborted stale availability responses", async () => {
    const controller = new AbortController();
    controller.abort();

    await assert.rejects(
      () =>
        fetchDoctorSlotsForDate(201, "2026-12-10", {
          signal: controller.signal,
          service: {
            ...patientDoctorsService,
            getDoctorAvailableSlots: async (_id, _params, opts) => {
              if (opts?.signal?.aborted) {
                throw new DOMException("Aborted", "AbortError");
              }
              return { success: true, data: [] };
            },
          },
        }),
      (err: unknown) => err instanceof DOMException && err.name === "AbortError"
    );
  });

  it("creates PENDING appointment in mock mode, marks slot REQUESTED, syncs appointments & dashboard, and resets cleanly", async () => {
    const token = createMockPatientToken(MOCK_PATIENT_NUMERIC_ID);
    const doctorsRes = await patientDoctorsService.listDoctors();
    const targetDoctor = doctorsRes.data.find((d) =>
      d.availableSlots.some((s) => s.status === "AVAILABLE")
    );
    assert.ok(targetDoctor, "Expected a mock doctor with an available slot");
    const targetSlot = targetDoctor.availableSlots.find(
      (s) => s.status === "AVAILABLE"
    )!;
    const targetMode = targetDoctor.consultationModes[0]!;

    const result = await submitDoctorBookingRequest({
      doctor: toDoctorDirectoryItem(targetDoctor),
      slot: targetSlot,
      consultationType: targetMode,
      reasonForVisit: "Mock integration check",
      auth: {
        isAuthenticated: true,
        isLoading: false,
        role: "PATIENT",
        isActive: true,
        hasProfile: true,
        accessToken: token,
      },
      appointmentsService: patientAppointmentsService,
    });

    assert.equal(result.status, "success");
    if (result.status !== "success") return;
    assert.equal(result.appointment.status, "PENDING");
    assert.equal(result.appointment.doctorId, targetDoctor.userId);
    assert.equal(result.appointment.availabilitySlotId, targetSlot.id);

    // Slot transitioned AVAILABLE -> REQUESTED in shared store and is excluded from available slots
    const storeSlot = getMockDoctorSlots().find((s) => s.id === targetSlot.id);
    assert.equal(storeSlot?.status, "REQUESTED");
    const refreshedSlots = await patientDoctorsService.getDoctorAvailableSlots(
      targetDoctor.userId,
      { slotDate: targetSlot.date }
    );
    assert.equal(
      refreshedSlots.data.some((s) => s.id === targetSlot.id),
      false
    );

    // Patient Appointments service sees the new PENDING appointment
    const listRes = await patientAppointmentsService.listAppointments(undefined, {
      token,
      role: "PATIENT",
    });
    assert.ok(
      listRes.data.some(
        (appt) =>
          appt.id === result.appointment.id && appt.status === "PENDING"
      )
    );

    // Dashboard snapshot sees the same appointment
    const snapshot = await patientDashboardService.getDashboardSnapshot({
      token,
      role: "PATIENT",
    });
    assert.ok(
      snapshot.appointments.data?.some(
        (appt) =>
          appt.id === result.appointment.id && appt.status === "PENDING"
      )
    );

    // Deterministic reset restores slot to AVAILABLE
    resetMockPatientAppointmentsState();
    const afterResetSlots = await patientDoctorsService.getDoctorAvailableSlots(
      targetDoctor.userId,
      { slotDate: targetSlot.date }
    );
    const resetSlot = afterResetSlots.data.find((s) => s.id === targetSlot.id);
    assert.equal(resetSlot?.status, "AVAILABLE");
  });
});
