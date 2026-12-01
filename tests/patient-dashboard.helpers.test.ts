import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computePatientProfileCompleteness,
  countUnreadConversationMessages,
  countUnreadNotifications,
  formatClockTime,
  formatDateOnlyConsistent,
  formatFileSize,
  getReferenceDateAndTime,
  normalizeClockTime,
  parseIsoDateOnly,
  selectRecentAppointments,
  selectRecentMedicalRecords,
  selectRecentPrescriptions,
  selectUpcomingAppointments,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientConversationPreview,
  PatientDashboardAppointment,
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientNotification,
  PatientProfile,
} from "@/types";

function makeAppointment(
  overrides: Partial<PatientDashboardAppointment>
): PatientDashboardAppointment {
  return {
    id: 1,
    patientId: 1,
    doctorId: 10,
    availabilitySlotId: 100,
    appointmentDate: "2026-12-10",
    startTime: "10:00:00",
    endTime: "10:30:00",
    consultationType: "VIRTUAL",
    status: "APPROVED",
    reasonForVisit: null,
    meetingLink: null,
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: null,
    doctor: null,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

describe("patient-dashboard.helpers", () => {
  it("validates calendar bounds on date-only strings without timezone drift", () => {
    assert.deepEqual(parseIsoDateOnly("2026-12-01"), {
      year: 2026,
      month: 12,
      day: 1,
    });
    assert.equal(parseIsoDateOnly("2026-02-30"), null);
    assert.equal(parseIsoDateOnly("invalid"), null);

    // Date-only values stay anchored to literal calendar day in UTC formatting
    assert.equal(
      formatDateOnlyConsistent("2026-12-01", { includeYear: true }),
      "Dec 1, 2026"
    );
    assert.equal(
      formatDateOnlyConsistent("2026-12-04", { includeWeekday: true }),
      "Fri, Dec 4"
    );

    assert.deepEqual(getReferenceDateAndTime("2026-12-01"), {
      date: "2026-12-01",
      time: "00:00:00",
    });
  });

  it("normalizes and formats wall-clock times deterministically", () => {
    assert.equal(normalizeClockTime("09:05"), "09:05:00");
    assert.equal(normalizeClockTime("24:00:00"), null);
    assert.equal(formatClockTime("00:15:00"), "12:15 AM");
    assert.equal(formatClockTime("13:45:00"), "1:45 PM");
    assert.equal(formatClockTime("bad"), "bad");
  });

  it("selects and sorts upcoming appointments chronologically and respects reference now", () => {
    const list: PatientDashboardAppointment[] = [
      makeAppointment({
        id: 1,
        appointmentDate: "2026-12-09",
        startTime: "14:00:00",
        endTime: "14:30:00",
        status: "PENDING",
      }),
      makeAppointment({
        id: 2,
        appointmentDate: "2026-12-04",
        startTime: "10:00:00",
        endTime: "10:30:00",
        status: "APPROVED",
      }),
      makeAppointment({
        id: 3,
        appointmentDate: "2026-12-04",
        startTime: "08:00:00",
        endTime: "08:30:00",
        status: "RESCHEDULED",
      }),
      makeAppointment({
        id: 4,
        appointmentDate: "2026-12-05",
        startTime: "09:00:00",
        endTime: "09:30:00",
        status: "CANCELLED",
      }),
      makeAppointment({
        id: 5,
        appointmentDate: "2026-11-28",
        startTime: "11:00:00",
        endTime: "11:30:00",
        status: "APPROVED",
      }),
    ];

    // Without `now`: purely status-based (hydration safe)
    const statusOnly = selectUpcomingAppointments(list);
    assert.deepEqual(
      statusOnly.map((a) => a.id),
      [5, 3, 2, 1]
    );

    // With explicit `now` after Dec 4 09:00 UTC: excludes id=5 and id=3 (already ended at 08:30)
    const withNow = selectUpcomingAppointments(list, {
      now: "2026-12-04T09:00:00.000Z",
      timeZone: "UTC",
      limit: 2,
    });
    assert.deepEqual(
      withNow.map((a) => a.id),
      [2, 1]
    );
  });

  it("selects recent appointments without mutating input", () => {
    const list: PatientDashboardAppointment[] = [
      makeAppointment({
        id: 1,
        appointmentDate: "2026-11-10",
        status: "COMPLETED",
      }),
      makeAppointment({
        id: 2,
        appointmentDate: "2026-11-20",
        status: "CANCELLED",
      }),
      makeAppointment({
        id: 3,
        appointmentDate: "2026-12-10",
        status: "APPROVED",
      }),
    ];

    const recentAll = selectRecentAppointments(list);
    assert.deepEqual(
      recentAll.map((a) => a.id),
      [2, 1]
    );

    const completedOnly = selectRecentAppointments(list, {
      includeCancelledOrRejected: false,
    });
    assert.deepEqual(
      completedOnly.map((a) => a.id),
      [1]
    );
  });

  it("selects recent records and prescriptions newest-first without mutation", () => {
    const records: PatientDashboardMedicalRecord[] = [
      {
        id: 1,
        patientId: 1,
        uploadedBy: 1,
        appointmentId: null,
        title: "Older",
        description: null,
        fileUrl: "/uploads/1.pdf",
        fileType: "application/pdf",
        fileSize: 100,
        createdAt: "2026-11-01T10:00:00.000Z",
      },
      {
        id: 2,
        patientId: 1,
        uploadedBy: 1,
        appointmentId: null,
        title: "Newer",
        description: null,
        fileUrl: "/uploads/2.pdf",
        fileType: "application/pdf",
        fileSize: 200,
        createdAt: "2026-11-20T10:00:00.000Z",
      },
    ];

    const recentRecs = selectRecentMedicalRecords(records, 1);
    assert.equal(recentRecs.length, 1);
    assert.equal(recentRecs[0].id, 2);
    assert.equal(records[0].id, 1);

    const prescriptions: PatientDashboardPrescription[] = [
      {
        id: 11,
        doctorId: 2,
        patientId: 1,
        appointmentId: null,
        diagnosis: "A",
        medicines: [],
        dosageInstructions: null,
        duration: null,
        additionalNotes: null,
        doctor: null,
        createdAt: "2026-11-02T10:00:00.000Z",
        updatedAt: "2026-11-02T10:00:00.000Z",
      },
      {
        id: 12,
        doctorId: 2,
        patientId: 1,
        appointmentId: null,
        diagnosis: "B",
        medicines: [],
        dosageInstructions: null,
        duration: null,
        additionalNotes: null,
        doctor: null,
        createdAt: "2026-11-22T10:00:00.000Z",
        updatedAt: "2026-11-22T10:00:00.000Z",
      },
    ];
    const recentRx = selectRecentPrescriptions(prescriptions, 1);
    assert.equal(recentRx[0].id, 12);
  });

  it("counts unread notifications and conversation messages accurately", () => {
    const notifications: PatientNotification[] = [
      {
        id: 1,
        userId: 1,
        title: "A",
        message: "m",
        notificationType: "T",
        relatedEntityId: null,
        relatedEntityType: null,
        isRead: false,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 2,
        userId: 1,
        title: "B",
        message: "m",
        notificationType: "T",
        relatedEntityId: null,
        relatedEntityType: null,
        isRead: true,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ];
    assert.equal(countUnreadNotifications(notifications), 1);

    const convs: PatientConversationPreview[] = [
      {
        conversationId: "conv_1_2",
        otherUserId: 2,
        otherUserName: "Dr. X",
        otherUserRole: "DOCTOR",
        appointmentId: null,
        lastMessage: "Hi",
        lastMessageAt: null,
        unreadCount: 3,
      },
      {
        conversationId: "conv_1_3",
        otherUserId: 3,
        otherUserName: "Dr. Y",
        otherUserRole: "DOCTOR",
        appointmentId: null,
        lastMessage: "Ok",
        lastMessageAt: null,
        unreadCount: -1,
      },
    ];
    assert.equal(countUnreadConversationMessages(convs), 3);
  });

  it("computes patient profile completeness and formats file sizes", () => {
    assert.equal(computePatientProfileCompleteness(null).percentage, 0);

    const partial: PatientProfile = {
      id: 1,
      userId: 1,
      fullName: "Ananya Patel",
      email: "ananya@example.com",
      phoneNumber: "+919800000201",
      bloodGroup: "O+",
    };
    const result = computePatientProfileCompleteness(partial);
    assert.equal(result.completedCount, 4);
    assert.equal(result.totalCount, 8);
    assert.equal(result.percentage, 50);
    assert.equal(result.isComplete, false);
    assert.deepEqual(result.missingFields, [
      "dateOfBirth",
      "gender",
      "address",
      "emergencyContact",
    ]);

    assert.equal(formatFileSize(0), "0 B");
    assert.equal(formatFileSize(-5), "0 B");
    assert.equal(formatFileSize(512), "512 B");
    assert.equal(formatFileSize(1536), "1.5 KB");
    assert.equal(formatFileSize(1048576), "1 MB");
  });
});
