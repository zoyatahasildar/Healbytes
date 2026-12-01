import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  mergeUpdatedAppointment,
  PatientAppointmentCancelModal,
  PatientAppointmentDetailModal,
  PatientAppointmentRescheduleModal,
  PatientAppointmentStatusBadge,
  PatientAppointmentsWorkspace,
  QuickActionsCard,
  UpcomingAppointmentsCard,
} from "@/components/patient";
import {
  PATIENT_NAV_GROUPS,
  PATIENT_PAGE_META,
  PATIENT_ROUTES,
} from "@/constants";
import { PatientAuthContext, type PatientAuthContextValue } from "@/context";
import {
  canCancelAppointment,
  canJoinAppointmentMeeting,
  canRescheduleAppointment,
  validateCancelAppointmentRequest,
  validateRescheduleAppointmentRequest,
} from "@/lib/patient-appointments.helpers";
import {
  createMockPatientToken,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import { patientAppointmentsService } from "@/services";
import type {
  PatientAppointment,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
  PatientProfile,
} from "@/types";

const SAMPLE_PROFILE: PatientProfile = {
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

function makeAuthContextValue(
  overrides: Partial<PatientAuthContextValue> = {}
): PatientAuthContextValue {
  return {
    patient: SAMPLE_PROFILE,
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
    profile: SAMPLE_PROFILE,
    accessToken: createMockPatientToken("pat_demo_ananya"),
    isAuthenticated: true,
    isLoading: false,
    login: async () => {
      throw new Error("unused");
    },
    register: async () => {
      throw new Error("unused");
    },
    logout: async () => {},
    refreshProfile: async () => SAMPLE_PROFILE,
    syncPatientProfile: () => {},
    ...overrides,
  };
}

function makeAppointment(
  overrides: Partial<PatientAppointment> = {}
): PatientAppointment {
  return {
    id: 101,
    patientId: 1,
    doctorId: 201,
    availabilitySlotId: 301,
    appointmentDate: "2026-12-08",
    startTime: "10:00:00",
    endTime: "10:30:00",
    consultationType: "VIRTUAL",
    status: "APPROVED",
    reasonForVisit: "Allergy follow-up",
    meetingLink: "https://meet.jit.si/healbytes-room-101",
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: 1,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 201,
      fullName: "Dr. Kavita Rao",
      email: "kavita.rao@healbytes.demo",
      phone: "+919800000301",
    },
    createdAt: "2026-11-29T09:00:00.000Z",
    updatedAt: "2026-11-29T10:00:00.000Z",
    ...overrides,
  };
}

const SAMPLE_DOCTOR_SUMMARY: PatientDoctorSummary = {
  id: 1,
  userId: 201,
  fullName: "Dr. Kavita Rao",
  email: "kavita.rao@healbytes.demo",
  phone: "+919800000301",
  specialization: "Allergy & Immunology",
  qualification: "MBBS, MD",
  experienceYears: 11,
  consultationFee: 750,
  profileImage: null,
  bio: "Respiratory and allergy specialist.",
  clinicAddress: "14 CareWell Medical Center, Indiranagar, Bengaluru",
  consultationModes: ["VIRTUAL", "IN_PERSON"],
  verificationStatus: "VERIFIED",
  availableSlots: [],
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-20T00:00:00.000Z",
};

const SAMPLE_SLOTS: PatientDoctorAvailableSlot[] = [
  {
    id: 302,
    doctorId: 201,
    date: "2026-12-12",
    startTime: "11:00:00",
    endTime: "11:30:00",
    slotDuration: 30,
    status: "AVAILABLE",
    createdAt: "2026-11-28T08:00:00.000Z",
  },
];

describe("Patient Appointments navigation & dashboard links (SSR verification)", () => {
  it("activates Patient Portal nav items and route metadata for all implemented modules", () => {
    assert.equal(
      PATIENT_PAGE_META[PATIENT_ROUTES.appointments]?.implemented,
      true
    );
    assert.equal(PATIENT_PAGE_META[PATIENT_ROUTES.doctors]?.implemented, true);
    assert.equal(PATIENT_PAGE_META[PATIENT_ROUTES.records]?.implemented, true);

    const allNavItems = PATIENT_NAV_GROUPS.flatMap((group) => group.items);
    const appointmentsNav = allNavItems.find(
      (item) => item.href === PATIENT_ROUTES.appointments
    );
    assert.ok(appointmentsNav);
    assert.equal(appointmentsNav.disabled, undefined);
    assert.equal(appointmentsNav.comingSoon, undefined);

    const doctorsNav = allNavItems.find(
      (item) => item.href === PATIENT_ROUTES.doctors
    );
    assert.ok(doctorsNav);
    assert.equal(doctorsNav.disabled, false);
    assert.equal(doctorsNav.comingSoon, false);

    const recordsNav = allNavItems.find(
      (item) => item.href === PATIENT_ROUTES.records
    );
    assert.ok(recordsNav);
    assert.equal(recordsNav.disabled, false);
    assert.equal(recordsNav.comingSoon, false);
  });

  it("activates Dashboard View all link and Quick Actions module shortcuts", () => {
    const upcomingHtml = renderToStaticMarkup(
      <UpcomingAppointmentsCard
        section={{
          status: "fulfilled",
          data: [makeAppointment()],
          error: null,
        }}
        isLoading={false}
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );
    assert.match(upcomingHtml, /View all/);
    assert.match(upcomingHtml, /href="\/patient\/appointments"/);

    const quickActionsHtml = renderToStaticMarkup(<QuickActionsCard />);
    assert.match(quickActionsHtml, /href="\/patient\/appointments"/);
    assert.match(quickActionsHtml, /Appointments/);
    assert.match(quickActionsHtml, /href="\/doctors"/);
    assert.match(quickActionsHtml, /href="\/patient\/records"/);
  });
});

describe("PatientAppointmentsWorkspace states, categories, filters, and meeting-link gating (SSR verification)", () => {
  it("renders initial loading skeleton inside PatientAuthContext", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Appointments/);
    assert.match(html, /Loading appointments/);
    assert.match(html, /animate-pulse/);
    assert.match(html, /Back to Dashboard/);
  });

  it("renders initial list-fetch error state with Retry action", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace initialError="Service temporarily unavailable" />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Unable to load appointments/);
    assert.match(html, /Service temporarily unavailable/);
    assert.match(html, /Retry/);
  });

  it("renders global empty state when patient has no appointments", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace initialAppointments={[]} />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Total Appointments/);
    assert.match(html, /No appointments yet/);
    assert.doesNotMatch(html, /href="\/doctors"/);
  });

  it("renders populated workspace with summary counts, category tabs, client filters, safe meeting gating, and action eligibility", () => {
    const appointments: PatientAppointment[] = [
      makeAppointment({
        id: 101,
        appointmentDate: "2026-12-08",
        status: "APPROVED",
        consultationType: "VIRTUAL",
        meetingLink: "https://meet.jit.si/safe-room-101",
        doctor: {
          id: 201,
          fullName: "Dr. Kavita Rao",
          email: "k@example.com",
          phone: "1",
        },
        reasonForVisit: "Allergy follow-up",
      }),
      makeAppointment({
        id: 102,
        doctorId: 202,
        appointmentDate: "2026-12-09",
        status: "PENDING",
        consultationType: "VIRTUAL",
        meetingLink: "https://meet.jit.si/blocked-pending-102",
        doctor: {
          id: 202,
          fullName: "Dr. Rohan Mehta",
          email: "r@example.com",
          phone: "2",
        },
        reasonForVisit: "BP review",
      }),
      makeAppointment({
        id: 103,
        doctorId: 203,
        appointmentDate: "2026-12-10",
        status: "RESCHEDULE_REQUESTED",
        consultationType: "VIRTUAL",
        meetingLink: "javascript:alert(1)",
        rescheduleRequestedDate: "2026-12-14",
        rescheduleRequestedTime: "16:00:00",
        doctor: {
          id: 203,
          fullName: "Dr. Priya Nair",
          email: "p@example.com",
          phone: "3",
        },
        reasonForVisit: "Wellness check",
      }),
      makeAppointment({
        id: 104,
        doctorId: 204,
        appointmentDate: "2026-11-18",
        status: "COMPLETED",
        consultationType: "IN_PERSON",
        meetingLink: null,
        doctor: {
          id: 204,
          fullName: "Dr. Arjun Sen",
          email: "a@example.com",
          phone: "4",
        },
      }),
      makeAppointment({
        id: 105,
        doctorId: 205,
        appointmentDate: "2026-11-20",
        status: "REJECTED",
        rejectionReason: "Clinic closed on holiday",
        doctor: {
          id: 205,
          fullName: "Dr. Meera Iyer",
          email: "m@example.com",
          phone: "5",
        },
      }),
    ];

    const upcomingHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace
          initialAppointments={appointments}
          initialCategory="upcoming"
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );

    // Summary counts & tabs
    assert.match(upcomingHtml, /Total Appointments/);
    assert.match(upcomingHtml, /Upcoming/);
    assert.match(upcomingHtml, /Completed/);
    assert.match(upcomingHtml, /Cancelled &amp; Declined/);
    assert.match(upcomingHtml, /role="tab"/);

    // Search and filter controls
    assert.match(upcomingHtml, /aria-label="Search appointments"/);
    assert.match(upcomingHtml, /aria-label="Filter by consultation type"/);
    assert.match(upcomingHtml, /aria-label="Filter by appointment status"/);
    assert.match(upcomingHtml, /aria-label="Filter by appointment date"/);

    // Upcoming items displayed; pending reschedule notice shown clearly as pending
    assert.match(upcomingHtml, /Dr\. Kavita Rao/);
    assert.match(upcomingHtml, /Dr\. Rohan Mehta/);
    assert.match(upcomingHtml, /Dr\. Priya Nair/);
    assert.match(
      upcomingHtml,
      /Reschedule request pending doctor approval/
    );

    // Safe meeting link gating: 101 allowed, 102 pending blocked, 103 javascript: blocked
    assert.match(upcomingHtml, /https:\/\/meet\.jit\.si\/safe-room-101/);
    assert.match(upcomingHtml, /Join Meeting/);
    assert.doesNotMatch(upcomingHtml, /blocked-pending-102/);
    assert.doesNotMatch(upcomingHtml, /javascript:alert/);

    // Completed & Cancelled/Declined categories
    const completedHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace
          initialAppointments={appointments}
          initialCategory="completed"
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(completedHtml, /Dr\. Arjun Sen/);
    assert.doesNotMatch(completedHtml, /Dr\. Kavita Rao/);

    const closedHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace
          initialAppointments={appointments}
          initialCategory="cancelled_rejected"
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(closedHtml, /Dr\. Meera Iyer/);
    assert.match(closedHtml, /Decline reason:/);
    assert.match(closedHtml, /Clinic closed on holiday/);

    // Category-specific empty state
    const emptyCompletedHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace
          initialAppointments={[appointments[0]]}
          initialCategory="completed"
          referenceNow="2026-12-01T08:00:00.000Z"
        />
      </PatientAuthContext.Provider>
    );
    assert.match(emptyCompletedHtml, /No completed appointments/);
  });

  it("renders session-expired state consistently when session is invalidated", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider value={makeAuthContextValue()}>
        <PatientAppointmentsWorkspace initialSessionExpired={true} />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Your patient session has expired/);
    assert.match(html, /Sign in again/);
    assert.match(html, /href="\/patient\/login"/);
  });
});

describe("PatientAppointmentDetailModal & status badge (SSR verification)", () => {
  it("renders status badges for all backend appointment statuses", () => {
    const statuses = [
      "PENDING",
      "APPROVED",
      "RESCHEDULE_REQUESTED",
      "RESCHEDULED",
      "COMPLETED",
      "CANCELLED",
      "REJECTED",
    ] as const;

    for (const status of statuses) {
      const html = renderToStaticMarkup(
        <PatientAppointmentStatusBadge status={status} />
      );
      assert.ok(html.length > 0);
    }
    assert.match(
      renderToStaticMarkup(<PatientAppointmentStatusBadge status="REJECTED" />),
      /Declined/
    );
  });

  it("renders full appointment detail with enriched doctor clinic address, specialization, and pending reschedule", () => {
    const appointment = makeAppointment({
      status: "RESCHEDULE_REQUESTED",
      rescheduleRequestedDate: "2026-12-15",
      rescheduleRequestedTime: "14:30:00",
    });

    const html = renderToStaticMarkup(
      <PatientAppointmentDetailModal
        isOpen={true}
        appointment={appointment}
        doctorSummary={SAMPLE_DOCTOR_SUMMARY}
        onClose={() => {}}
      />
    );

    assert.match(html, /Appointment #101/);
    assert.match(html, /Dr\. Kavita Rao/);
    assert.match(html, /Allergy &amp; Immunology/);
    assert.match(html, /14 CareWell Medical Center, Indiranagar, Bengaluru/);
    assert.match(html, /Allergy follow-up/);
    assert.match(
      html,
      /Pending Reschedule Request \(Awaiting Doctor Approval\)/
    );
    assert.match(html, /not yet approved/);
    // RESCHEDULE_REQUESTED must not expose Join Meeting link
    assert.doesNotMatch(html, /Join Meeting/);
  });

  it("renders context-aware cancellation vs decline labels and handles optional doctor enrichment failure gracefully", () => {
    const cancelledAppt = makeAppointment({
      status: "CANCELLED",
      rejectionReason: "Patient travelling out of town",
    });

    const cancelledHtml = renderToStaticMarkup(
      <PatientAppointmentDetailModal
        isOpen={true}
        appointment={cancelledAppt}
        doctorSummary={null}
        doctorError="Doctor service timeout"
        onRetryDoctorSummary={() => {}}
        onClose={() => {}}
      />
    );

    assert.match(cancelledHtml, /Cancellation Reason/);
    assert.match(cancelledHtml, /Patient travelling out of town/);
    assert.match(cancelledHtml, /Doctor service timeout/);
    assert.match(cancelledHtml, /Retry/);
    assert.match(cancelledHtml, /Dr\. Kavita Rao/);

    const declinedAppt = makeAppointment({
      status: "REJECTED",
      rejectionReason: "Doctor unavailable on selected day",
    });
    const declinedHtml = renderToStaticMarkup(
      <PatientAppointmentDetailModal
        isOpen={true}
        appointment={declinedAppt}
        onClose={() => {}}
      />
    );
    assert.match(declinedHtml, /Decline Reason/);
    assert.match(declinedHtml, /Doctor unavailable on selected day/);
  });

  it("enforces safe meeting-link gating in detail modal", () => {
    const safeHtml = renderToStaticMarkup(
      <PatientAppointmentDetailModal
        isOpen={true}
        appointment={makeAppointment({
          consultationType: "VIRTUAL",
          status: "RESCHEDULED",
          meetingLink: "https://meet.jit.si/rescheduled-safe",
        })}
        onClose={() => {}}
      />
    );
    assert.match(safeHtml, /Join Meeting/);
    assert.match(safeHtml, /https:\/\/meet\.jit\.si\/rescheduled-safe/);

    const unsafeHtml = renderToStaticMarkup(
      <PatientAppointmentDetailModal
        isOpen={true}
        appointment={makeAppointment({
          consultationType: "VIRTUAL",
          status: "APPROVED",
          meetingLink: "javascript:alert(1)",
        })}
        onClose={() => {}}
      />
    );
    assert.doesNotMatch(unsafeHtml, /Join Meeting/);
    assert.doesNotMatch(unsafeHtml, /javascript:alert/);
  });
});

describe("Cancel & Reschedule modals, eligibility, validation, and mutation states (SSR + Node logic verification)", () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    resetMockPatientAppointmentsState();
    (globalThis as { window?: unknown }).window = undefined;
  });

  afterEach(() => {
    resetMockPatientAppointmentsState();
    (globalThis as { window?: unknown }).window = originalWindow;
  });

  it("enforces cancellation eligibility and 500-char validation while preserving failure inputs and showing returned status/reason", () => {
    assert.equal(canCancelAppointment({ status: "PENDING" }), true);
    assert.equal(canCancelAppointment({ status: "APPROVED" }), true);
    assert.equal(
      canCancelAppointment({ status: "RESCHEDULE_REQUESTED" }),
      true
    );
    assert.equal(canCancelAppointment({ status: "RESCHEDULED" }), true);
    assert.equal(canCancelAppointment({ status: "COMPLETED" }), false);

    assert.equal(
      validateCancelAppointmentRequest({ reason: "x".repeat(500) }).valid,
      true
    );
    assert.equal(
      validateCancelAppointmentRequest({ reason: "x".repeat(501) }).valid,
      false
    );

    // Failed submission preserves entered reason
    const failedCancelHtml = renderToStaticMarkup(
      <PatientAppointmentCancelModal
        isOpen={true}
        appointment={makeAppointment({ status: "PENDING" })}
        onClose={() => {}}
        onConfirmCancel={async () => makeAppointment()}
        initialReason="Unable to travel"
        initialConfirmed={true}
        initialSubmitError="Network error while cancelling"
      />
    );
    assert.match(failedCancelHtml, /Could not cancel appointment/);
    assert.match(failedCancelHtml, /Network error while cancelling/);
    assert.match(failedCancelHtml, /Unable to travel/);

    // Successful submission displays backend-returned CANCELLED status and reason
    const successCancelHtml = renderToStaticMarkup(
      <PatientAppointmentCancelModal
        isOpen={true}
        appointment={makeAppointment({ status: "APPROVED" })}
        onClose={() => {}}
        onConfirmCancel={async () => makeAppointment()}
        initialResult={makeAppointment({
          status: "CANCELLED",
          rejectionReason: "Schedule conflict",
        })}
      />
    );
    assert.match(successCancelHtml, /Appointment Cancelled/);
    assert.match(successCancelHtml, /Cancelled/);
    assert.match(successCancelHtml, /Schedule conflict/);
  });

  it("rejects PENDING appointments in Reschedule modal and supports slot preference + custom date/time fallback + pending result", () => {
    assert.equal(canRescheduleAppointment({ status: "PENDING" }), false);
    assert.equal(canRescheduleAppointment({ status: "APPROVED" }), true);
    assert.equal(
      canRescheduleAppointment({ status: "RESCHEDULE_REQUESTED" }),
      true
    );
    assert.equal(canRescheduleAppointment({ status: "RESCHEDULED" }), true);

    const pendingRejectHtml = renderToStaticMarkup(
      <PatientAppointmentRescheduleModal
        isOpen={true}
        appointment={makeAppointment({ status: "PENDING" })}
        onClose={() => {}}
        loadAvailableSlots={async () => []}
        onSubmitReschedule={async () => makeAppointment()}
      />
    );
    assert.match(pendingRejectHtml, /Rescheduling unavailable/);
    assert.match(
      pendingRejectHtml,
      /Pending appointments cannot be rescheduled/
    );

    // Slot-preferred rendering
    const slotsHtml = renderToStaticMarkup(
      <PatientAppointmentRescheduleModal
        isOpen={true}
        appointment={makeAppointment({ status: "APPROVED" })}
        onClose={() => {}}
        loadAvailableSlots={async () => SAMPLE_SLOTS}
        onSubmitReschedule={async () => makeAppointment()}
        initialSlots={SAMPLE_SLOTS}
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );
    assert.match(slotsHtml, /Current Scheduled Appointment/);
    assert.match(slotsHtml, /Proposed New Schedule/);
    assert.match(slotsHtml, /Available Slots \(1\)/);
    assert.match(slotsHtml, /Dec 12, 2026/);
    assert.match(slotsHtml, /reschedule reasons are not currently saved/);

    // Custom date/time fallback when slots fail or are empty, preserving entered values on error
    const fallbackErrorHtml = renderToStaticMarkup(
      <PatientAppointmentRescheduleModal
        isOpen={true}
        appointment={makeAppointment({ status: "APPROVED" })}
        onClose={() => {}}
        loadAvailableSlots={async () => []}
        onSubmitReschedule={async () => makeAppointment()}
        initialSlots={[]}
        initialSlotsError="Slot service offline"
        initialRequestedDate="2026-12-18"
        initialRequestedTime="15:00"
        initialSubmitError="Selected time conflict"
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );
    assert.match(fallbackErrorHtml, /Slot service offline/);
    assert.match(fallbackErrorHtml, /Selected time conflict/);
    assert.match(fallbackErrorHtml, /value="2026-12-18"/);
    assert.match(fallbackErrorHtml, /value="15:00"/);

    // Future date/time validation via helper
    const pastValidation = validateRescheduleAppointmentRequest(
      {
        rescheduleRequestedDate: "2026-11-30",
        rescheduleRequestedTime: "10:00",
      },
      { now: "2026-12-01T10:00:00.000Z", timeZone: "UTC" }
    );
    assert.equal(pastValidation.valid, false);
    assert.match(pastValidation.dateError ?? "", /past date/);

    // Pending result display after RESCHEDULE_REQUESTED — never described as approved
    const pendingResultHtml = renderToStaticMarkup(
      <PatientAppointmentRescheduleModal
        isOpen={true}
        appointment={makeAppointment({ status: "APPROVED" })}
        onClose={() => {}}
        loadAvailableSlots={async () => SAMPLE_SLOTS}
        onSubmitReschedule={async () => makeAppointment()}
        initialResult={makeAppointment({
          status: "RESCHEDULE_REQUESTED",
          appointmentDate: "2026-12-12",
          startTime: "11:00:00",
          endTime: "11:30:00",
          rescheduleRequestedDate: "2026-12-12",
          rescheduleRequestedTime: "11:00:00",
        })}
      />
    );
    assert.match(
      pendingResultHtml,
      /Pending Doctor Review — Not Approved Yet/
    );
    assert.match(pendingResultHtml, /Reschedule Requested/);
    assert.match(pendingResultHtml, /RESCHEDULE_REQUESTED/);
    assert.doesNotMatch(pendingResultHtml, /Reschedule Approved/i);
  });

  it("updates appointment list state on mutation success and preserves state on service error (Node unit test, not browser DOM interaction)", async () => {
    const token = createMockPatientToken("pat_demo_ananya");
    const listBefore = await patientAppointmentsService.listAppointments(
      undefined,
      { token, role: "PATIENT" }
    );
    assert.ok(listBefore.data.length >= 2);

    // Reschedule PENDING appointment (id=102) fails without mutating list
    await assert.rejects(
      () =>
        patientAppointmentsService.rescheduleAppointment(
          102,
          {
            rescheduleRequestedDate: "2026-12-20",
            rescheduleRequestedTime: "10:00",
          },
          { token, role: "PATIENT" }
        ),
      /Cannot transition appointment from PENDING/
    );

    // Reschedule APPROVED appointment (id=101) succeeds with RESCHEDULE_REQUESTED and merges cleanly
    const rescheduled = await patientAppointmentsService.rescheduleAppointment(
      101,
      { newSlotId: 302 },
      { token, role: "PATIENT" }
    );
    assert.equal(rescheduled.data.status, "RESCHEDULE_REQUESTED");
    const afterReschedule = mergeUpdatedAppointment(
      listBefore.data,
      rescheduled.data
    );
    assert.equal(
      afterReschedule.find((a) => a.id === 101)?.status,
      "RESCHEDULE_REQUESTED"
    );

    // Cancel appointment (id=102) succeeds and preserves returned cancellation reason
    const cancelled = await patientAppointmentsService.cancelAppointment(
      102,
      { reason: "Need another day" },
      { token, role: "PATIENT" }
    );
    assert.equal(cancelled.data.status, "CANCELLED");
    assert.equal(cancelled.data.rejectionReason, "Need another day");
    const afterCancel = mergeUpdatedAppointment(afterReschedule, cancelled.data);
    assert.equal(
      afterCancel.find((a) => a.id === 102)?.status,
      "CANCELLED"
    );

    // Verify safe meeting helper matches UI expectation
    assert.equal(
      canJoinAppointmentMeeting(
        makeAppointment({
          consultationType: "VIRTUAL",
          status: "APPROVED",
          meetingLink: "https://meet.jit.si/valid",
        })
      ),
      true
    );
  });
});
