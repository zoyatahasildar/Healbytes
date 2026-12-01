import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroSection } from "@/components/landing";
import {
  buildCanonicalDoctorQueryKey,
  buildSpecializationOptions,
  DEFAULT_DOCTOR_DISCOVERY_STATE,
  DoctorDirectoryCard,
  DoctorDiscoveryWorkspace,
  fetchDoctorDirectoryResults,
  getActiveFilterChips,
  hasActiveDiscoveryFilters,
  parseDiscoveryFormState,
  QuickActionsCard,
  sanitizeDoctorDirectoryItems,
} from "@/components/patient";
import {
  PATIENT_NAV_GROUPS,
  PATIENT_PAGE_META,
  PATIENT_ROUTES,
} from "@/constants";
import {
  AuthContext,
  type AuthContextValue,
  PatientAuthContext,
  type PatientAuthContextValue,
} from "@/context";
import { toDoctorDirectoryItem } from "@/lib/patient-doctors.helpers";
import {
  createMockPatientToken,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import { patientDoctorsService } from "@/services";
import type {
  DoctorProfile,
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

function makeDoctorAuthContext(
  isAuthenticated = true
): AuthContextValue {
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
    id: 9001, // Distinct DoctorProfile.id to verify userId is used for routing
    userId: 201,
    fullName: "Dr. Kavita Rao",
    email: "private.kavita.rao@healbytes.demo",
    phone: "+919800000301",
    specialization: "Allergy & Immunology",
    qualification: "MBBS, MD",
    experienceYears: 12,
    consultationFee: 850,
    profileImage: null,
    bio: "Allergy specialist",
    clinicAddress: "14 Indiranagar, Bengaluru",
    consultationModes: ["IN_PERSON", "VIRTUAL"],
    verificationStatus: "VERIFIED",
    availableSlots: [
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
      {
        id: 302,
        doctorId: 201,
        date: "2026-12-07",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "BOOKED",
        createdAt: "2026-11-30T00:00:00.000Z",
      },
    ],
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Phase 8C — Navigation integration", () => {
  it("enables Find Doctors in PATIENT_NAV_GROUPS, PATIENT_PAGE_META, QuickActionsCard, and HeroSection", () => {
    assert.equal(PATIENT_PAGE_META[PATIENT_ROUTES.doctors]?.implemented, true);

    const allItems = PATIENT_NAV_GROUPS.flatMap((group) => group.items);
    const doctorsNav = allItems.find(
      (item) => item.href === PATIENT_ROUTES.doctors
    );
    assert.ok(doctorsNav);
    assert.equal(doctorsNav.disabled, false);
    assert.equal(doctorsNav.comingSoon, false);

    const quickActionsHtml = renderToStaticMarkup(<QuickActionsCard />);
    assert.match(quickActionsHtml, /href="\/doctors"/);
    assert.match(quickActionsHtml, /Find Doctors/);

    const heroHtml = renderToStaticMarkup(<HeroSection />);
    assert.match(heroHtml, /href="\/doctors"/);
  });
});

describe("Phase 8C — Public vs Patient-aware & Non-patient behavior (SSR verification)", () => {
  it("renders public directory without patient authentication and without booking buttons", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorDiscoveryWorkspace
          initialDoctors={[makeDoctorSummary()]}
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Public Directory/);
    assert.match(html, /Patient Sign In/);
    assert.match(html, /Dr\. Kavita Rao/);
    assert.doesNotMatch(html, /My Appointments/);
    assert.doesNotMatch(html, /Book Appointment/i);
  });

  it("renders patient-aware navigation for authenticated PATIENT users", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthenticatedPatientContext()}>
        <DoctorDiscoveryWorkspace
          initialDoctors={[makeDoctorSummary()]}
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Patient Portal Directory/);
    assert.match(html, /Signed in as Ananya Patel/);
    assert.match(html, /href="\/patient\/dashboard"/);
    assert.match(html, /href="\/patient\/appointments"/);
    assert.match(html, /My Appointments/);
  });

  it("does not grant patient booking privileges to non-patient users (e.g., signed-in doctor)", () => {
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={makeDoctorAuthContext(true)}>
        <PatientAuthContext.Provider value={makePatientAuthContext()}>
          <DoctorDiscoveryWorkspace
            initialDoctors={[makeDoctorSummary()]}
            referenceNow="2026-12-01T08:00:00.000Z"
          />
        </PatientAuthContext.Provider>
      </AuthContext.Provider>
    );

    assert.match(html, /Public Directory/);
    assert.match(html, /Public Browsing Mode/);
    assert.doesNotMatch(html, /Patient Portal Directory/);
    assert.doesNotMatch(html, /My Appointments/);
    assert.doesNotMatch(html, /Book Appointment/i);
  });
});

describe("Phase 8C — DoctorDirectoryCard privacy, verification & routing", () => {
  it("displays privacy-safe fields, strips email/phone, and links View Profile to user_id", () => {
    const rawDoctor = makeDoctorSummary({
      id: 9999,
      userId: 201,
      email: "secret-doctor@healbytes.demo",
      phone: "+919999988888",
    });
    const directoryItem = toDoctorDirectoryItem(rawDoctor);

    const html = renderToStaticMarkup(
      <DoctorDirectoryCard
        doctor={directoryItem}
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );

    assert.match(html, /Dr\. Kavita Rao/);
    assert.match(html, /Allergy &amp; Immunology/);
    assert.match(html, /MBBS, MD/);
    assert.match(html, /12 years experience/);
    assert.match(html, /₹850/);
    assert.match(html, /In-Person/);
    assert.match(html, /Virtual/);
    assert.match(html, /Verified/);
    assert.match(html, /Dec 8/);
    assert.match(html, /10:00 AM/);

    // View Profile uses doctor.userId (201), NOT DoctorProfile.id (9999)
    assert.match(html, /href="\/doctors\/201"/);
    assert.doesNotMatch(html, /href="\/doctors\/9999"/);

    // Email and phone must NEVER be rendered
    assert.doesNotMatch(html, /secret-doctor@healbytes\.demo/);
    assert.doesNotMatch(html, /\+919999988888/);
    assert.doesNotMatch(html, /Book Appointment/i);
  });

  it("renders PENDING and REJECTED verification statuses accurately without implying VERIFIED", () => {
    const pendingHtml = renderToStaticMarkup(
      <DoctorDirectoryCard
        doctor={toDoctorDirectoryItem(
          makeDoctorSummary({ verificationStatus: "PENDING" })
        )}
      />
    );
    assert.match(pendingHtml, /Pending Verification/);
    assert.doesNotMatch(pendingHtml, />Verified</);

    const rejectedHtml = renderToStaticMarkup(
      <DoctorDirectoryCard
        doctor={toDoctorDirectoryItem(
          makeDoctorSummary({ verificationStatus: "REJECTED" })
        )}
      />
    );
    assert.match(rejectedHtml, /Not Verified/);
    assert.doesNotMatch(rejectedHtml, />Verified</);
  });
});

describe("Phase 8C — Search, Filters, Specialization & Clear behavior", () => {
  beforeEach(() => {
    resetMockPatientAppointmentsState();
  });

  afterEach(() => {
    resetMockPatientAppointmentsState();
  });

  it("searches by doctor name, specialization, consultation mode, fee range, and available date via patientDoctorsService", async () => {
    // Search by name
    const byName = await fetchDoctorDirectoryResults(
      parseDiscoveryFormState({
        ...DEFAULT_DOCTOR_DISCOVERY_STATE,
        query: "Kavita",
      }).normalizedParams,
      { service: patientDoctorsService }
    );
    assert.equal(byName.length, 1);
    assert.equal(byName[0]?.doctorId, 201);

    // Search by specialization (including mock value not in static MEDICAL_SPECIALIZATIONS)
    const bySpec = await fetchDoctorDirectoryResults(
      parseDiscoveryFormState({
        ...DEFAULT_DOCTOR_DISCOVERY_STATE,
        specialization: "Allergy & Immunology",
      }).normalizedParams,
      { service: patientDoctorsService }
    );
    assert.equal(bySpec.length, 1);
    assert.equal(bySpec[0]?.specialization, "Allergy & Immunology");

    // Search by consultation mode
    const byMode = await fetchDoctorDirectoryResults(
      parseDiscoveryFormState({
        ...DEFAULT_DOCTOR_DISCOVERY_STATE,
        consultationMode: "VIRTUAL",
      }).normalizedParams,
      { service: patientDoctorsService }
    );
    assert.ok(byMode.length >= 1);
    assert.ok(
      byMode.every((doc) => doc.consultationModes.includes("VIRTUAL"))
    );

    // Search by fee range
    const byFee = await fetchDoctorDirectoryResults(
      parseDiscoveryFormState({
        ...DEFAULT_DOCTOR_DISCOVERY_STATE,
        minFee: "700",
        maxFee: "900",
      }).normalizedParams,
      { service: patientDoctorsService }
    );
    assert.ok(byFee.length >= 1);
    assert.ok(
      byFee.every(
        (doc) => doc.consultationFee >= 700 && doc.consultationFee <= 900
      )
    );

    // Search by available date
    const firstDoctor = byName[0];
    const openDate = firstDoctor?.availableSlots.find(
      (slot) => slot.status === "AVAILABLE"
    )?.date;
    assert.ok(openDate);

    const byDate = await fetchDoctorDirectoryResults(
      parseDiscoveryFormState({
        ...DEFAULT_DOCTOR_DISCOVERY_STATE,
        availableDate: openDate,
      }).normalizedParams,
      { service: patientDoctorsService }
    );
    assert.ok(
      byDate.some((doc) => doc.doctorId === firstDoctor?.doctorId)
    );
  });

  it("validates invalid fee ranges and dates without dispatching invalid queries", () => {
    const invalidRange = parseDiscoveryFormState({
      ...DEFAULT_DOCTOR_DISCOVERY_STATE,
      minFee: "1500",
      maxFee: "500",
    });
    assert.equal(invalidRange.isValid, false);
    assert.ok(invalidRange.rangeError);

    const invalidDate = parseDiscoveryFormState({
      ...DEFAULT_DOCTOR_DISCOVERY_STATE,
      availableDate: "2026-02-30",
    });
    assert.equal(invalidDate.isValid, false);
    assert.ok(invalidDate.dateError);
  });

  it("preserves backend specializations not in MEDICAL_SPECIALIZATIONS without silent mapping", () => {
    const options = buildSpecializationOptions(
      [
        toDoctorDirectoryItem(
          makeDoctorSummary({ specialization: "Allergy & Immunology" })
        ),
        toDoctorDirectoryItem(
          makeDoctorSummary({ userId: 203, specialization: "General Medicine" })
        ),
      ],
      "Sports Medicine"
    );

    const values = options.map((opt) => opt.value);
    assert.ok(values.includes("Allergy & Immunology"));
    assert.ok(values.includes("General Medicine"));
    assert.ok(values.includes("Sports Medicine"));
    assert.ok(values.includes("Cardiology"));
  });

  it("tracks active filter chips, canonical query keys, and clear-filters state", () => {
    const activeState = {
      ...DEFAULT_DOCTOR_DISCOVERY_STATE,
      query: "Rao",
      specialization: "Cardiology",
      consultationMode: "VIRTUAL" as const,
      minFee: "500",
      maxFee: "1200",
      availableDate: "2026-12-08",
    };

    assert.equal(hasActiveDiscoveryFilters(activeState), true);
    assert.equal(getActiveFilterChips(activeState).length, 6);
    assert.equal(hasActiveDiscoveryFilters(DEFAULT_DOCTOR_DISCOVERY_STATE), false);
    assert.equal(getActiveFilterChips(DEFAULT_DOCTOR_DISCOVERY_STATE).length, 0);

    const keyA = buildCanonicalDoctorQueryKey(
      parseDiscoveryFormState(activeState).normalizedParams
    );
    const keyB = buildCanonicalDoctorQueryKey(
      parseDiscoveryFormState({
        ...activeState,
        query: "  Rao  ",
      }).normalizedParams
    );
    assert.equal(keyA, keyB);
  });
});

describe("Phase 8C — Empty, Error, Loading, Malformed & Stale-Request states", () => {
  it("renders initial loading skeleton, global empty state, filtered empty state, and error + retry state", () => {
    const loadingHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorDiscoveryWorkspace initialLoading={true} />
      </PatientAuthContext.Provider>
    );
    assert.match(loadingHtml, /aria-label="Loading doctors"/);

    const globalEmptyHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorDiscoveryWorkspace initialDoctors={[]} />
      </PatientAuthContext.Provider>
    );
    assert.match(globalEmptyHtml, /No doctors available right now/);
    assert.match(globalEmptyHtml, /Refresh/);

    const filteredEmptyHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorDiscoveryWorkspace
          initialDoctors={[]}
          initialFilters={{ query: "Nonexistent" }}
        />
      </PatientAuthContext.Provider>
    );
    assert.match(filteredEmptyHtml, /No doctors match your search/);
    assert.match(filteredEmptyHtml, /Clear all filters/);

    const errorHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makePatientAuthContext()}>
        <DoctorDiscoveryWorkspace initialError="Network error loading doctors." />
      </PatientAuthContext.Provider>
    );
    assert.match(errorHtml, /Could not load doctors/);
    assert.match(errorHtml, /Network error loading doctors\./);
    assert.match(errorHtml, /Retry/);
  });

  it("safely filters out malformed doctor entries and strips contact info", () => {
    const sanitized = sanitizeDoctorDirectoryItems([
      null,
      "invalid",
      { id: 1, userId: -5, fullName: "Invalid ID" },
      { id: 2, userId: 205, fullName: "" },
      makeDoctorSummary({
        id: 888,
        userId: 206,
        email: "leak@healbytes.demo",
        phone: "+911234567890",
      }),
    ]);

    assert.equal(sanitized.length, 1);
    assert.equal(sanitized[0]?.doctorId, 206);
    assert.equal("email" in sanitized[0]!, false);
    assert.equal("phone" in sanitized[0]!, false);
  });

  it("prevents stale aborted requests from overwriting newer results", async () => {
    let resolveSlow: ((value: { success: true; data: PatientDoctorSummary[] }) => void) | undefined;
    const slowController = new AbortController();

    const fakeService = {
      listDoctors: async () => ({
        success: true as const,
        data: [makeDoctorSummary({ userId: 202, fullName: "Dr. Newer Result" })],
      }),
      searchDoctors: async (
        _params?: unknown,
        options?: { signal?: AbortSignal }
      ) => {
        return new Promise<{ success: true; data: PatientDoctorSummary[] }>(
          (resolve, reject) => {
            resolveSlow = resolve;
            options?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          }
        );
      },
    };

    const slowPromise = fetchDoctorDirectoryResults(
      { name: "Slow" },
      { signal: slowController.signal, service: fakeService }
    );
    const fastPromise = fetchDoctorDirectoryResults(
      {},
      { service: fakeService }
    );

    // Abort slow request before it resolves, simulating newer request superseding it
    slowController.abort();
    resolveSlow?.({
      success: true,
      data: [makeDoctorSummary({ userId: 999, fullName: "Dr. Stale Result" })],
    });

    const fastResults = await fastPromise;
    assert.equal(fastResults[0]?.fullName, "Dr. Newer Result");

    await assert.rejects(slowPromise, (err: unknown) => {
      return err instanceof DOMException && err.name === "AbortError";
    });
  });
});
