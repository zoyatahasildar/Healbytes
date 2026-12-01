import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  NotificationsCard,
  PatientDashboardStats,
  PatientDashboardWorkspace,
  ProfileSummaryCard,
  QuickActionsCard,
  RecentPrescriptionsCard,
  RecentRecordsCard,
  UpcomingAppointmentsCard,
} from "@/components/patient";
import { PatientAuthContext } from "@/context";
import { createMockDashboardSnapshot } from "@/services";
import type { PatientDashboardAppointment, PatientProfile } from "@/types";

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

describe("Patient Dashboard UI cards (SSR render verification)", () => {
  it("renders loading skeletons and unavailable KPI states without false zeros", () => {
    const loadingHtml = renderToStaticMarkup(
      <PatientDashboardStats snapshot={null} isLoading={true} />
    );
    assert.match(loadingHtml, /animate-pulse/);

    const partial = createMockDashboardSnapshot("partial_error");
    const partialHtml = renderToStaticMarkup(
      <PatientDashboardStats
        snapshot={partial}
        isLoading={false}
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );
    assert.match(partialHtml, /Unavailable/);
    assert.match(partialHtml, /Records section failed to load/);
  });

  it("renders ProfileSummaryCard completeness and active profile link", () => {
    const html = renderToStaticMarkup(
      <ProfileSummaryCard profile={SAMPLE_PROFILE} />
    );
    assert.match(html, /Ananya Patel/);
    assert.match(html, /O\+/);
    assert.match(html, /role="progressbar"/);
    assert.match(html, /100% Complete/);
    assert.match(html, /href="\/patient\/profile"/);
    assert.match(html, /Manage profile details/);
  });

  it("gates virtual meeting links by status and safe URL protocol in UpcomingAppointmentsCard", () => {
    const appointments: PatientDashboardAppointment[] = [
      {
        id: 1,
        patientId: 1,
        doctorId: 201,
        availabilitySlotId: 1,
        appointmentDate: "2026-12-04",
        startTime: "10:00:00",
        endTime: "10:30:00",
        consultationType: "VIRTUAL",
        status: "APPROVED",
        reasonForVisit: "Check-in",
        meetingLink: "https://meet.jit.si/valid-room",
        rejectionReason: null,
        rescheduleRequestedDate: null,
        rescheduleRequestedTime: null,
        patient: null,
        doctor: {
          id: 201,
          fullName: "Dr. Kavita Rao",
          email: "k@example.com",
          phone: "123",
        },
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 2,
        patientId: 1,
        doctorId: 202,
        availabilitySlotId: 2,
        appointmentDate: "2026-12-05",
        startTime: "11:00:00",
        endTime: "11:30:00",
        consultationType: "VIRTUAL",
        status: "PENDING",
        reasonForVisit: "Pending visit",
        meetingLink: "https://meet.jit.si/should-not-render-pending",
        rejectionReason: null,
        rescheduleRequestedDate: null,
        rescheduleRequestedTime: null,
        patient: null,
        doctor: {
          id: 202,
          fullName: "Dr. Rohan Mehta",
          email: "r@example.com",
          phone: "456",
        },
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: 3,
        patientId: 1,
        doctorId: 203,
        availabilitySlotId: 3,
        appointmentDate: "2026-12-06",
        startTime: "12:00:00",
        endTime: "12:30:00",
        consultationType: "VIRTUAL",
        status: "APPROVED",
        reasonForVisit: "Unsafe scheme",
        meetingLink: "javascript:alert(1)",
        rejectionReason: null,
        rescheduleRequestedDate: null,
        rescheduleRequestedTime: null,
        patient: null,
        doctor: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const html = renderToStaticMarkup(
      <UpcomingAppointmentsCard
        section={{ status: "fulfilled", data: appointments, error: null }}
        isLoading={false}
        referenceNow="2026-12-01T08:00:00.000Z"
      />
    );

    assert.match(html, /https:\/\/meet\.jit\.si\/valid-room/);
    assert.doesNotMatch(html, /should-not-render-pending/);
    assert.doesNotMatch(html, /javascript:alert/);
    assert.match(html, /href="\/patient\/appointments"/);
    assert.match(html, /View all/);
  });

  it("renders RecentRecordsCard without exposing raw file URLs", () => {
    const populated = createMockDashboardSnapshot("populated");
    const html = renderToStaticMarkup(
      <RecentRecordsCard section={populated.medicalRecords} isLoading={false} />
    );
    assert.match(html, /Complete Blood Count/);
    assert.match(html, /PDF/);
    assert.doesNotMatch(html, /\/uploads\/demo-cbc-report\.pdf/);
    assert.doesNotMatch(html, /<a\b/);
  });

  it("renders RecentPrescriptionsCard, NotificationsCard, and QuickActionsCard with active Appointments and disabled unfinished routes", () => {
    const populated = createMockDashboardSnapshot("populated");

    const rxHtml = renderToStaticMarkup(
      <RecentPrescriptionsCard
        section={populated.prescriptions}
        isLoading={false}
        downloadingPrescriptionId={null}
        downloadError={null}
        onDownloadPdf={() => {}}
      />
    );
    assert.match(rxHtml, /Seasonal allergic rhinitis/);
    assert.match(rxHtml, /Dr\. Priya Nair/);
    assert.match(rxHtml, /2 medicines/);
    assert.match(rxHtml, /Download PDF/);

    const notifHtml = renderToStaticMarkup(
      <NotificationsCard
        section={populated.notifications}
        isLoading={false}
        busyNotificationId={null}
        isMarkingAll={false}
        mutationError="Temporary error"
        onMarkAsRead={() => {}}
        onMarkAllAsRead={() => {}}
      />
    );
    assert.match(notifHtml, /1 unread/);
    assert.match(notifHtml, /Mark all read/);
    assert.match(notifHtml, /Mark read/);
    assert.match(notifHtml, /Temporary error/);

    const actionsHtml = renderToStaticMarkup(<QuickActionsCard />);
    assert.match(actionsHtml, /href="\/patient\/appointments"/);
    assert.match(actionsHtml, /href="\/doctors"/);
    assert.match(actionsHtml, /Appointments/);
    assert.match(actionsHtml, /Find Doctors/);
    assert.match(actionsHtml, /Coming Soon/);
    assert.match(actionsHtml, /aria-disabled="true"/);
    assert.doesNotMatch(actionsHtml, /href="\/patient\/records"/);
    assert.doesNotMatch(actionsHtml, /href="\/patient\/prescriptions"/);
    assert.doesNotMatch(actionsHtml, /href="\/patient\/messages"/);
  });

  it("renders empty and error states cleanly across all dashboard cards", () => {
    const empty = createMockDashboardSnapshot("empty");
    const partial = createMockDashboardSnapshot("partial_error");

    const emptyAppts = renderToStaticMarkup(
      <UpcomingAppointmentsCard
        section={empty.appointments}
        isLoading={false}
      />
    );
    assert.match(emptyAppts, /No upcoming appointments/);

    const emptyRecords = renderToStaticMarkup(
      <RecentRecordsCard section={empty.medicalRecords} isLoading={false} />
    );
    assert.match(emptyRecords, /No medical records yet/);

    const errorRecords = renderToStaticMarkup(
      <RecentRecordsCard
        section={partial.medicalRecords}
        isLoading={false}
        onRetry={() => {}}
      />
    );
    assert.match(errorRecords, /Unable to load medical records/);
    assert.match(errorRecords, /Retry/);

    const emptyRx = renderToStaticMarkup(
      <RecentPrescriptionsCard
        section={empty.prescriptions}
        isLoading={false}
        downloadingPrescriptionId={null}
        downloadError={null}
        onDownloadPdf={() => {}}
      />
    );
    assert.match(emptyRx, /No prescriptions yet/);

    const emptyNotifs = renderToStaticMarkup(
      <NotificationsCard
        section={empty.notifications}
        isLoading={false}
        busyNotificationId={null}
        isMarkingAll={false}
        mutationError={null}
        onMarkAsRead={() => {}}
        onMarkAllAsRead={() => {}}
      />
    );
    assert.match(emptyNotifs, /No notifications yet/);
  });

  it("renders PatientDashboardWorkspace with personalized welcome inside PatientAuthContext", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider
        value={{
          patient: SAMPLE_PROFILE,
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
          profile: SAMPLE_PROFILE,
          accessToken: "mock_hb_patient_token_pat_demo_ananya",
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
        }}
      >
        <PatientDashboardWorkspace />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Welcome back, Ananya/);
    assert.match(html, /Patient Portal/);
    assert.match(html, /Refresh/);
    assert.match(html, /Profile Summary/);
    assert.match(html, /Quick Actions/);
  });
});
