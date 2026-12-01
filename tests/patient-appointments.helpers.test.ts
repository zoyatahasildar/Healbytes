import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canCancelAppointment,
  canJoinAppointmentMeeting,
  canRescheduleAppointment,
  filterPatientAppointments,
  isSafeAppointmentMeetingUrl,
  selectAppointmentsByCategory,
  sortAppointmentsChronologically,
  validateCancelAppointmentRequest,
  validateRescheduleAppointmentRequest,
} from "@/lib/patient-appointments.helpers";
import type { PatientAppointment } from "@/types";

function makeAppointment(
  overrides: Partial<PatientAppointment>
): PatientAppointment {
  return {
    id: 1,
    patientId: 1,
    doctorId: 201,
    availabilitySlotId: 301,
    appointmentDate: "2026-12-10",
    startTime: "10:00:00",
    endTime: "10:30:00",
    consultationType: "VIRTUAL",
    status: "APPROVED",
    reasonForVisit: "Routine follow-up",
    meetingLink: "https://meet.jit.si/healbytes-room-1",
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: 1,
      fullName: "Ananya Patel",
      email: "ananya@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 201,
      fullName: "Dr. Kavita Rao",
      email: "kavita@healbytes.demo",
      phone: "+919800000301",
    },
    createdAt: "2026-11-30T08:00:00.000Z",
    updatedAt: "2026-11-30T08:00:00.000Z",
    ...overrides,
  };
}

describe("patient-appointments.helpers", () => {
  it("groups appointments by category (upcoming, completed, cancelled_rejected, all)", () => {
    const items: PatientAppointment[] = [
      makeAppointment({
        id: 1,
        appointmentDate: "2026-12-08",
        startTime: "09:00:00",
        status: "PENDING",
      }),
      makeAppointment({
        id: 2,
        appointmentDate: "2026-12-05",
        startTime: "14:00:00",
        status: "APPROVED",
      }),
      makeAppointment({
        id: 3,
        appointmentDate: "2026-11-20",
        startTime: "11:00:00",
        status: "COMPLETED",
      }),
      makeAppointment({
        id: 4,
        appointmentDate: "2026-11-25",
        startTime: "10:00:00",
        status: "CANCELLED",
      }),
      makeAppointment({
        id: 5,
        appointmentDate: "2026-11-28",
        startTime: "16:00:00",
        status: "REJECTED",
      }),
      makeAppointment({
        id: 6,
        appointmentDate: "2026-12-06",
        startTime: "12:00:00",
        status: "RESCHEDULE_REQUESTED",
      }),
    ];

    const upcoming = selectAppointmentsByCategory(items, "upcoming", {
      now: "2026-12-01T09:00:00.000Z",
      timeZone: "UTC",
    });
    assert.deepEqual(
      upcoming.map((a) => a.id),
      [2, 6, 1]
    );

    const completed = selectAppointmentsByCategory(items, "completed");
    assert.deepEqual(
      completed.map((a) => a.id),
      [3]
    );

    const closed = selectAppointmentsByCategory(items, "cancelled_rejected");
    assert.deepEqual(
      closed.map((a) => a.id),
      [5, 4]
    );

    const all = selectAppointmentsByCategory(items, "all");
    assert.deepEqual(
      all.map((a) => a.id),
      [1, 6, 2, 5, 4, 3]
    );
  });

  it("supports client-side search, filters, and non-mutating chronological sorting", () => {
    const items: PatientAppointment[] = [
      makeAppointment({
        id: 10,
        appointmentDate: "2026-12-10",
        startTime: "11:00:00",
        consultationType: "VIRTUAL",
        status: "APPROVED",
        reasonForVisit: "Allergy follow-up",
        doctor: {
          id: 201,
          fullName: "Dr. Kavita Rao",
          email: "k@example.com",
          phone: "1",
        },
      }),
      makeAppointment({
        id: 11,
        appointmentDate: "2026-12-04",
        startTime: "09:30:00",
        consultationType: "IN_PERSON",
        status: "PENDING",
        reasonForVisit: "Blood pressure review",
        doctor: {
          id: 202,
          fullName: "Dr. Rohan Mehta",
          email: "r@example.com",
          phone: "2",
        },
      }),
      makeAppointment({
        id: 12,
        appointmentDate: "2026-12-04",
        startTime: "09:30:00",
        consultationType: "VIRTUAL",
        status: "RESCHEDULED",
        reasonForVisit: "Skin rash check",
        doctor: {
          id: 203,
          fullName: "Dr. Priya Nair",
          email: "p@example.com",
          phone: "3",
        },
      }),
    ];

    const sortedAsc = sortAppointmentsChronologically(items, "asc");
    assert.deepEqual(
      sortedAsc.map((a) => a.id),
      [11, 12, 10]
    );
    // Input array was not mutated
    assert.deepEqual(
      items.map((a) => a.id),
      [10, 11, 12]
    );

    const byDoctor = filterPatientAppointments(items, {
      search: "mehta",
    });
    assert.deepEqual(
      byDoctor.map((a) => a.id),
      [11]
    );

    const byReason = filterPatientAppointments(items, {
      search: "ALLERGY",
    });
    assert.deepEqual(
      byReason.map((a) => a.id),
      [10]
    );

    const byModeAndDate = filterPatientAppointments(items, {
      consultationType: "VIRTUAL",
      date: "2026-12-04",
    });
    assert.deepEqual(
      byModeAndDate.map((a) => a.id),
      [12]
    );

    const byStatus = filterPatientAppointments(items, {
      status: "RESCHEDULED",
    });
    assert.deepEqual(
      byStatus.map((a) => a.id),
      [12]
    );
  });

  it("enforces cancellation and reschedule eligibility across all backend statuses", () => {
    // PENDING: cancellable, NOT reschedulable
    assert.equal(canCancelAppointment({ status: "PENDING" }), true);
    assert.equal(canRescheduleAppointment({ status: "PENDING" }), false);

    // APPROVED, RESCHEDULE_REQUESTED, RESCHEDULED: both cancellable and reschedulable
    for (const status of [
      "APPROVED",
      "RESCHEDULE_REQUESTED",
      "RESCHEDULED",
    ] as const) {
      assert.equal(canCancelAppointment({ status }), true);
      assert.equal(canRescheduleAppointment({ status }), true);
    }

    // Terminal statuses: REJECTED, CANCELLED, COMPLETED -> neither allowed
    for (const status of ["REJECTED", "CANCELLED", "COMPLETED"] as const) {
      assert.equal(canCancelAppointment({ status }), false);
      assert.equal(canRescheduleAppointment({ status }), false);
    }
  });

  it("gates virtual meeting links by consultationType, status, and safe HTTP(S) URL", () => {
    assert.equal(isSafeAppointmentMeetingUrl("https://meet.jit.si/abc"), true);
    assert.equal(isSafeAppointmentMeetingUrl("http://localhost:3000/room"), true);
    assert.equal(isSafeAppointmentMeetingUrl("javascript:alert(1)"), false);
    assert.equal(isSafeAppointmentMeetingUrl("/relative/path"), false);
    assert.equal(isSafeAppointmentMeetingUrl(null), false);

    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "VIRTUAL",
        status: "APPROVED",
        meetingLink: "https://meet.jit.si/room-1",
      }),
      true
    );
    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "VIRTUAL",
        status: "RESCHEDULED",
        meetingLink: "https://meet.jit.si/room-2",
      }),
      true
    );
    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "VIRTUAL",
        status: "PENDING",
        meetingLink: "https://meet.jit.si/room-3",
      }),
      false
    );
    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "VIRTUAL",
        status: "COMPLETED",
        meetingLink: "https://meet.jit.si/room-4",
      }),
      false
    );
    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "IN_PERSON",
        status: "APPROVED",
        meetingLink: "https://meet.jit.si/room-5",
      }),
      false
    );
    assert.equal(
      canJoinAppointmentMeeting({
        consultationType: "VIRTUAL",
        status: "APPROVED",
        meetingLink: "javascript:alert(1)",
      }),
      false
    );
  });

  it("validates cancellation reasons and both reschedule request forms", () => {
    assert.equal(validateCancelAppointmentRequest().valid, true);
    assert.equal(
      validateCancelAppointmentRequest({ reason: "Schedule conflict" }).valid,
      true
    );
    const longCancel = validateCancelAppointmentRequest({
      reason: "x".repeat(501),
    });
    assert.equal(longCancel.valid, false);
    assert.match(longCancel.reasonError ?? "", /500 characters/);

    const refNow = "2026-12-01T10:00:00.000Z";

    // Empty reschedule request fails
    const emptyReschedule = validateRescheduleAppointmentRequest(
      {},
      { now: refNow, timeZone: "UTC" }
    );
    assert.equal(emptyReschedule.valid, false);
    assert.ok(emptyReschedule.formError);

    // Slot-based reschedule
    assert.equal(
      validateRescheduleAppointmentRequest(
        { newSlotId: 302, reason: "Prefer afternoon" },
        { now: refNow, timeZone: "UTC" }
      ).valid,
      true
    );
    assert.equal(
      validateRescheduleAppointmentRequest(
        { newSlotId: 0 },
        { now: refNow, timeZone: "UTC" }
      ).valid,
      false
    );

    // Date/time-based reschedule
    const pastDate = validateRescheduleAppointmentRequest(
      {
        rescheduleRequestedDate: "2026-11-30",
        rescheduleRequestedTime: "12:00",
      },
      { now: refNow, timeZone: "UTC" }
    );
    assert.equal(pastDate.valid, false);
    assert.match(pastDate.dateError ?? "", /past date/);

    const pastTimeToday = validateRescheduleAppointmentRequest(
      {
        rescheduleRequestedDate: "2026-12-01",
        rescheduleRequestedTime: "09:30",
      },
      { now: refNow, timeZone: "UTC" }
    );
    assert.equal(pastTimeToday.valid, false);
    assert.match(pastTimeToday.timeError ?? "", /already passed today/);

    const badCalendar = validateRescheduleAppointmentRequest(
      {
        rescheduleRequestedDate: "2026-02-30",
        rescheduleRequestedTime: "12:00",
      },
      { now: refNow, timeZone: "UTC" }
    );
    assert.equal(badCalendar.valid, false);
    assert.ok(badCalendar.dateError);

    const validDateTime = validateRescheduleAppointmentRequest(
      {
        rescheduleRequestedDate: "2026-12-06",
        rescheduleRequestedTime: "14:30",
      },
      { now: refNow, timeZone: "UTC" }
    );
    assert.equal(validDateTime.valid, true);
  });
});
