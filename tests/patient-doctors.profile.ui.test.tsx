import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DoctorDirectoryCard,
  DoctorProfileBookingWorkspace,
  extractAvailableDates,
  fetchDoctorProfileById,
  fetchDoctorSlotsForDate,
  parseDoctorIdParam,
  partitionSlotsForDate,
  reconcileSelectedSlotId,
  sanitizeAvailableSlots,
  sanitizeDoctorProfile,
} from "@/components/patient";
import {
  AuthContext,
  type AuthContextValue,
  PatientAuthContext,
  type PatientAuthContextValue,
} from "@/context";
import { toDoctorDirectoryItem } from "@/lib/patient-doctors.helpers";
import { ApiClientError } from "@/services";
import {
  createMockPatientToken,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import type { PatientDoctorsAdapter } from "@/services/patient-doctors/patient-doctors.service";
import type {
  DoctorProfile,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
  PatientProfile,
} from "@/types";

const SAMPLE_PATIENT_PROFILE: PatientProfile = {
  id: 1,
  userId: "pat_demo_ananya",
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

function makeAuthenticatedPatientContext(): PatientAuthContextValue {
  return makePatientAuthContext({
    patient: SAMPLE_PATIENT_PROFILE,
    user: {
      id: "pat_demo_ananya",
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phoneNumber: "+919800000201",
      role: "PATIENT",
      isActive: true,
      createdAt: "2026-11-30T00:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
    },
    profile: SAMPLE_PATIENT_PROFILE,
    accessToken: createMockPatientToken("pat_demo_ananya"),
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
    id: 9001, // Distinct DoctorProfile.id so tests verify userId is used
    userId: 201,
    fullName: "Dr. Kavita Rao",
    email: "private.kavita.rao@healbytes.demo",
    phone: "+919800000301",
    specialization: "Allergy & Immunology",
    qualification: "MBBS, MD (Immunology)",
    experienceYears: 12,
    consultationFee: 850,
    profileImage: "https://cdn.healbytes.demo/doctors/kavita.jpg",
    bio: "Board-certified specialist focusing on respiratory and food allergies.",
    clinicAddress: "14 Indiranagar, Bengaluru",
    consultationModes: ["IN_PERSON", "VIRTUAL"],
    verificationStatus: "VERIFIED",
    availableSlots: [
      {
        id: 302,
        doctorId: 201,
        date: "2026-12-08",
        startTime: "14:00:00",
        endTime: "14:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: "2026-11-30T00:00:00.000Z",
      },
      {
        id: 301,
        doctorId: 201,
        date: "2026-12-08",
        startTime: "10:00:00",
        endTime: "10:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: "2026-11-30T00:00:00.000Z",
      },
    ],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  resetMockPatientAppointmentsState();
});

afterEach(() => {
  resetMockPatientAppointmentsState();
});

describe("Phase 8D — Route ID validation & user_id usage", () => {
  it("validates doctorId strictly as a positive integer", () => {
    assert.equal(parseDoctorIdParam("201"), 201);
    assert.equal(parseDoctorIdParam(201), 201);
    assert.equal(parseDoctorIdParam(" 42 "), 42);

    assert.equal(parseDoctorIdParam("0"), null);
    assert.equal(parseDoctorIdParam("-5"), null);
    assert.equal(parseDoctorIdParam("12.5"), null);
    assert.equal(parseDoctorIdParam("12abc"), null);
    assert.equal(parseDoctorIdParam("abc"), null);
    assert.equal(parseDoctorIdParam(""), null);
    assert.equal(parseDoctorIdParam(0), null);
    assert.equal(parseDoctorIdParam(-1), null);
    assert.equal(parseDoctorIdParam(null), null);
  });

  it("renders a friendly not-found state for invalid doctor IDs without crashing", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace doctorIdParam="not-a-number" />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Invalid Doctor Profile Link/);
    assert.match(html, /Back to Doctors/);
    assert.match(html, /href="\/doctors"/);
  });

  it("uses doctor user_id in directory card links and API profile requests", async () => {
    const doctor = makeDoctorSummary({ id: 9999, userId: 201 });
    const cardHtml = renderToStaticMarkup(
      <DoctorDirectoryCard
        doctor={toDoctorDirectoryItem(doctor)}
        referenceNow="2026-12-01T09:00:00"
      />
    );
    assert.match(cardHtml, /href="\/doctors\/201"/);
    assert.doesNotMatch(cardHtml, /\/doctors\/9999/);

    const requestedIds: number[] = [];
    const mockService: PatientDoctorsAdapter = {
      listDoctors: async () => ({ success: true, data: [] }),
      searchDoctors: async () => ({ success: true, data: [] }),
      getDoctorById: async (doctorId) => {
        requestedIds.push(doctorId);
        return { success: true, data: doctor };
      },
      getDoctorAvailableSlots: async () => ({ success: true, data: [] }),
    };

    const result = await fetchDoctorProfileById(201, { service: mockService });
    assert.deepEqual(requestedIds, [201]);
    assert.equal(result.notFound, false);
    assert.equal(result.doctor?.doctorId, 201);
    assert.equal(result.doctor?.userId, 201);
  });
});

describe("Phase 8D — Public, Patient-aware & Non-patient rendering", () => {
  it("renders public doctor profile without authentication and without appointment submission", () => {
    const doctor = makeDoctorSummary();
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSlots={doctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Public Profile/);
    assert.match(html, /Dr\. Kavita Rao/);
    assert.match(html, /Allergy &amp; Immunology/);
    assert.match(html, /Back to Doctors/);
    assert.doesNotMatch(html, /Patient Dashboard/);
    assert.doesNotMatch(html, /Confirm Booking/i);
    assert.doesNotMatch(html, /Submit Appointment/i);
  });

  it("renders patient-aware navigation for authenticated PATIENT users", () => {
    const doctor = makeDoctorSummary();
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSlots={doctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Patient Portal/);
    assert.match(html, /Patient Dashboard/);
    assert.match(html, /href="\/patient\/dashboard"/);
  });

  it("renders public preview notice for signed-in non-patient users (e.g., doctor)", () => {
    const doctor = makeDoctorSummary();
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={makeDoctorAuthContext(true)}>
        <PatientAuthContext.Provider value={makePatientAuthContext()}>
          <DoctorProfileBookingWorkspace
            doctorIdParam="201"
            initialDoctor={doctor}
            initialSlots={doctor.availableSlots}
            initialSelectedDate="2026-12-08"
            referenceNow="2026-12-01T09:00:00"
          />
        </PatientAuthContext.Provider>
      </AuthContext.Provider>
    );

    assert.match(html, /Viewing Public Doctor Profile/);
    assert.doesNotMatch(html, /Patient Dashboard/);
  });
});

describe("Phase 8D — Profile fields, privacy & verification status", () => {
  it("displays all profile fields and never exposes email or phone", () => {
    const doctor = makeDoctorSummary();
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSlots={doctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Dr\. Kavita Rao/);
    assert.match(html, /Allergy &amp; Immunology/);
    assert.match(html, /MBBS, MD \(Immunology\)/);
    assert.match(html, /12 years experience/);
    assert.match(html, /Board-certified specialist focusing on respiratory/);
    assert.match(html, /₹850/);
    assert.match(html, /14 Indiranagar, Bengaluru/);
    assert.match(html, /https:\/\/cdn\.healbytes\.demo\/doctors\/kavita\.jpg/);
    assert.match(html, /In-Person/);
    assert.match(html, /Virtual/);

    // Privacy: email & phone must never appear
    assert.doesNotMatch(html, /private\.kavita\.rao@healbytes\.demo/);
    assert.doesNotMatch(html, /\+919800000301/);

    // No invented ratings/reviews/popularity
    assert.doesNotMatch(html, /reviews/i);
    assert.doesNotMatch(html, /patients treated/i);
  });

  it("renders only supported consultation modes and excludes unsupported modes", () => {
    const inPersonOnlyDoctor = makeDoctorSummary({
      consultationModes: ["IN_PERSON"],
    });
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={inPersonOnlyDoctor}
          initialSlots={inPersonOnlyDoctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /In-Person/);
    assert.doesNotMatch(html, /Virtual/);
  });

  it("displays PENDING and REJECTED verification statuses accurately without implying VERIFIED", () => {
    const pendingDoctor = makeDoctorSummary({ verificationStatus: "PENDING" });
    const pendingHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={pendingDoctor}
          initialSlots={pendingDoctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(pendingHtml, /Pending Verification/);
    assert.match(pendingHtml, /Verification is currently under review/);

    const rejectedDoctor = makeDoctorSummary({ verificationStatus: "REJECTED" });
    const rejectedHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={rejectedDoctor}
          initialSlots={rejectedDoctor.availableSlots}
          initialSelectedDate="2026-12-08"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(rejectedHtml, /Not Verified/);
    assert.match(rejectedHtml, /Doctor credentials are not verified/);
  });
});

describe("Phase 8D — Loading, Error, Retry & Not-Found states", () => {
  it("renders profile loading skeleton, not-found state, and profile error + retry state", () => {
    const loadingHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialIsLoadingProfile={true}
        />
      </PatientAuthContext.Provider>
    );
    assert.match(loadingHtml, /aria-label="Loading doctor profile"/);

    const notFoundHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialNotFound={true}
        />
      </PatientAuthContext.Provider>
    );
    assert.match(notFoundHtml, /Doctor Not Found/);
    assert.match(notFoundHtml, /Back to Doctors/);

    const errorHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialProfileError="Service temporarily unavailable."
        />
      </PatientAuthContext.Provider>
    );
    assert.match(errorHtml, /Could not load doctor profile/);
    assert.match(errorHtml, /Service temporarily unavailable\./);
    assert.match(errorHtml, /Retry/);
  });

  it("handles 404, malformed responses, and retry via fetchDoctorProfileById", async () => {
    let attempts = 0;
    const retryableService: PatientDoctorsAdapter = {
      listDoctors: async () => ({ success: true, data: [] }),
      searchDoctors: async () => ({ success: true, data: [] }),
      getDoctorById: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new ApiClientError(
            { message: "Network error", code: "NETWORK_ERROR", statusCode: 503 },
            503
          );
        }
        return { success: true, data: makeDoctorSummary() };
      },
      getDoctorAvailableSlots: async () => ({ success: true, data: [] }),
    };

    await assert.rejects(
      () => fetchDoctorProfileById(201, { service: retryableService }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 503
    );

    const retryResult = await fetchDoctorProfileById(201, {
      service: retryableService,
    });
    assert.equal(retryResult.notFound, false);
    assert.equal(retryResult.doctor?.fullName, "Dr. Kavita Rao");

    const notFoundService: PatientDoctorsAdapter = {
      ...retryableService,
      getDoctorById: async () => {
        throw new ApiClientError(
          { message: "Not found", code: "NOT_FOUND", statusCode: 404 },
          404
        );
      },
    };
    const notFoundResult = await fetchDoctorProfileById(999, {
      service: notFoundService,
    });
    assert.equal(notFoundResult.notFound, true);
    assert.equal(notFoundResult.doctor, null);

    const malformedService: PatientDoctorsAdapter = {
      ...retryableService,
      getDoctorById: async () => ({
        success: true,
        data: { broken: true } as unknown as PatientDoctorSummary,
      }),
    };
    await assert.rejects(
      () => fetchDoctorProfileById(201, { service: malformedService }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );
  });

  it("safely sanitizes malformed doctor and slot payloads", () => {
    assert.equal(sanitizeDoctorProfile(null), null);
    assert.equal(sanitizeDoctorProfile({ userId: -1, fullName: "X" }), null);

    const sanitized = sanitizeDoctorProfile(makeDoctorSummary());
    assert.ok(sanitized);
    assert.equal("email" in sanitized, false);
    assert.equal("phone" in sanitized, false);

    const cleanSlots = sanitizeAvailableSlots([
      {
        id: 1,
        doctorId: 201,
        date: "2026-12-08",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
      },
      {
        id: -5,
        date: "invalid-date",
        startTime: "09:00:00",
        endTime: "09:30:00",
        status: "AVAILABLE",
      },
    ]);
    assert.equal(cleanSlots.length, 1);
    assert.equal(cleanSlots[0]?.id, 1);
  });
});

describe("Phase 8D — Date selection, chronological slots, past slots & visual selection", () => {
  it("groups slots chronologically, marks past same-day slots disabled, and keeps selection visual-only", () => {
    const slots: PatientDoctorAvailableSlot[] = [
      {
        id: 3,
        doctorId: 201,
        date: "2026-12-01",
        startTime: "18:00:00",
        endTime: "18:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
      {
        id: 1,
        doctorId: 201,
        date: "2026-12-01",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
      {
        id: 2,
        doctorId: 201,
        date: "2026-12-01",
        startTime: "14:00:00",
        endTime: "14:30:00",
        slotDuration: 30,
        status: "BOOKED",
        createdAt: null,
      },
    ];

    // Reference time: 2026-12-01 12:00:00 -> 09:00 is past, 14:00 is BOOKED, 18:00 is AVAILABLE
    const partitioned = partitionSlotsForDate(
      slots,
      "2026-12-01",
      "2026-12-01T12:00:00"
    );
    assert.deepEqual(
      partitioned.orderedSlots.map((entry) => entry.slot.id),
      [1, 2, 3]
    );
    assert.equal(partitioned.orderedSlots[0]?.isPast, true);
    assert.equal(partitioned.orderedSlots[0]?.isSelectable, false);
    assert.equal(partitioned.orderedSlots[1]?.isUnavailable, true);
    assert.equal(partitioned.orderedSlots[1]?.isSelectable, false);
    assert.equal(partitioned.orderedSlots[2]?.isSelectable, true);

    const doctor = makeDoctorSummary({ availableSlots: slots });
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSlots={slots}
          initialSelectedDate="2026-12-01"
          initialSelectedSlotId={3}
          initialSelectedMode="VIRTUAL"
          referenceNow="2026-12-01T12:00:00"
        />
      </PatientAuthContext.Provider>
    );

    // Chronological order: 9:00 AM before 2:00 PM before 6:00 PM
    const idx9 = html.indexOf("9:00 AM");
    const idx2 = html.indexOf("2:00 PM");
    const idx6 = html.indexOf("6:00 PM");
    assert.ok(idx9 > -1 && idx2 > idx9 && idx6 > idx2);

    // Past & unavailable labels
    assert.match(html, /Past/);
    assert.match(html, /Unavailable/);
    assert.match(html, /disabled=""/);

    // Visual-only selection preview, no submission
    assert.match(html, /Selected Slot Preview \(Booking Not Submitted\)/);
    assert.match(html, /Mode: Virtual/);
    assert.doesNotMatch(html, /Confirm Appointment/i);
  });

  it("excludes dates whose slots are all in the past from available dates", () => {
    const dates = extractAvailableDates(
      [
        {
          id: 1,
          doctorId: 201,
          date: "2026-12-01",
          startTime: "09:00:00",
          endTime: "09:30:00",
          slotDuration: 30,
          status: "AVAILABLE",
          createdAt: null,
        },
        {
          id: 2,
          doctorId: 201,
          date: "2026-12-02",
          startTime: "10:00:00",
          endTime: "10:30:00",
          slotDuration: 30,
          status: "AVAILABLE",
          createdAt: null,
        },
      ],
      "2026-12-01T15:00:00"
    );

    assert.deepEqual(dates, ["2026-12-02"]);
  });

  it("clears selected slot when refreshed slots no longer have it available", () => {
    const refreshedSlots: PatientDoctorAvailableSlot[] = [
      {
        id: 10,
        doctorId: 201,
        date: "2026-12-08",
        startTime: "10:00:00",
        endTime: "10:30:00",
        slotDuration: 30,
        status: "BOOKED",
        createdAt: null,
      },
      {
        id: 11,
        doctorId: 201,
        date: "2026-12-08",
        startTime: "11:00:00",
        endTime: "11:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
    ];

    assert.equal(
      reconcileSelectedSlotId(
        10,
        refreshedSlots,
        "2026-12-08",
        "2026-12-01T09:00:00"
      ),
      null
    );
    assert.equal(
      reconcileSelectedSlotId(
        11,
        refreshedSlots,
        "2026-12-08",
        "2026-12-01T09:00:00"
      ),
      11
    );
  });

  it("renders availability loading, empty dates, empty date slots, and availability error + retry states", () => {
    const doctor = makeDoctorSummary({ availableSlots: [] });

    const noDatesHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={doctor}
          initialSlots={[]}
        />
      </PatientAuthContext.Provider>
    );
    assert.match(noDatesHtml, /No available dates/);

    const loadingSlotsHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={makeDoctorSummary()}
          initialSelectedDate="2026-12-08"
          initialIsLoadingAvailability={true}
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(loadingSlotsHtml, /aria-label="Loading available slots"/);

    const noSlotsHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={makeDoctorSummary()}
          initialSelectedDate="2026-12-09"
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(noSlotsHtml, /No slots available for this date/);

    const availErrorHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorProfileBookingWorkspace
          doctorIdParam="201"
          initialDoctor={makeDoctorSummary()}
          initialSelectedDate="2026-12-08"
          initialAvailabilityError="Failed to load availability."
          referenceNow="2026-12-01T09:00:00"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(availErrorHtml, /Could not load time slots/);
    assert.match(availErrorHtml, /Failed to load availability\./);
    assert.match(availErrorHtml, /Retry/);
  });

  it("fetches date-specific slots, retries on failure, and respects AbortSignal for stale responses", async () => {
    const calls: Array<{ doctorId: number; slotDate?: string }> = [];
    let attempt = 0;
    const mockService: PatientDoctorsAdapter = {
      listDoctors: async () => ({ success: true, data: [] }),
      searchDoctors: async () => ({ success: true, data: [] }),
      getDoctorById: async () => ({ success: true, data: makeDoctorSummary() }),
      getDoctorAvailableSlots: async (doctorId, params, options) => {
        calls.push({ doctorId, slotDate: params?.slotDate });
        attempt += 1;
        if (options?.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        if (attempt === 1) {
          throw new ApiClientError(
            { message: "Temporary timeout", code: "TIMEOUT", statusCode: 504 },
            504
          );
        }
        return {
          success: true,
          data: makeDoctorSummary().availableSlots,
        };
      },
    };

    await assert.rejects(
      () => fetchDoctorSlotsForDate(201, "2026-12-08", { service: mockService }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 504
    );

    const retrySlots = await fetchDoctorSlotsForDate(201, "2026-12-08", {
      service: mockService,
    });
    assert.equal(retrySlots.length, 2);
    assert.deepEqual(calls, [
      { doctorId: 201, slotDate: "2026-12-08" },
      { doctorId: 201, slotDate: "2026-12-08" },
    ]);

    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () =>
        fetchDoctorSlotsForDate(201, "2026-12-09", {
          signal: controller.signal,
          service: mockService,
        }),
      (err: unknown) => err instanceof Error && err.name === "AbortError"
    );
  });
});
