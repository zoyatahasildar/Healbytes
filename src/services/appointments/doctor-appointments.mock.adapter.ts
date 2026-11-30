import {
  canTransitionAppointmentStatus,
  filterDoctorAppointments,
  validateOptionalReason,
  validateRescheduleProposal,
  validateSlotForApprovalOrReschedule,
} from "@/lib/doctor-appointments.validators";
import { ApiClientError } from "@/services/api/client";
import {
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import type {
  ApiResponse,
  AppointmentActionResult,
  AppointmentStatus,
  CancelAppointmentRequest,
  DoctorAppointment,
  DoctorAppointmentsAdapter,
  DoctorAvailabilityConfig,
  ListDoctorAppointmentsParams,
  RejectAppointmentRequest,
  RescheduleAppointmentRequest,
} from "@/types";

const MOCK_APPOINTMENTS_STORAGE_KEY =
  "healbytes_mock_doctor_appointments_v1";

/**
 * Generates a future or past weekday ISO timestamp aligned to local 09:00–17:00
 * clinic hours so synthetic appointments align with default availability.
 */
function buildRelativeWeekdayIso(
  weekdayOffset: number,
  hour: number,
  minute: number
): string {
  const date = new Date();
  date.setSeconds(0, 0);
  const step = weekdayOffset >= 0 ? 1 : -1;
  let remaining = Math.abs(weekdayOffset);

  while (remaining > 0) {
    date.setDate(date.getDate() + step);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      remaining--;
    }
  }

  // Ensure day 0 offset never lands on a weekend.
  while (date.getDay() === 0 || date.getDay() === 6) {
    date.setDate(date.getDate() + 1);
  }

  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export function createSeededMockAppointments(
  doctorId: string
): DoctorAppointment[] {
  const nowIso = new Date().toISOString();
  const slot1 = buildRelativeWeekdayIso(1, 10, 0);
  const slot2 = buildRelativeWeekdayIso(1, 11, 30);
  const slot3 = buildRelativeWeekdayIso(2, 14, 30);
  const slot4 = buildRelativeWeekdayIso(3, 15, 30);
  const pastSlot1 = buildRelativeWeekdayIso(-2, 10, 30);
  const pastSlot2 = buildRelativeWeekdayIso(-4, 15, 0);
  const pastSlot3 = buildRelativeWeekdayIso(-1, 16, 0);

  return [
    {
      id: `${doctorId}_apt_1`,
      patientId: "pat_synth_101",
      patientName: "Amina Tariq",
      scheduledAt: slot1,
      durationMinutes: 30,
      mode: "video",
      status: "confirmed",
      reason: "Hypertension medication review & blood pressure log",
      meetingUrl: "https://meet.healbytes.example/consult/hb-101-amina",
      patient: {
        id: "pat_synth_101",
        fullName: "Amina Tariq",
        age: 42,
        gender: "Female",
        phoneNumber: "+1 (555) 301-4410",
      },
      patientNotes:
        "Uploaded 14-day home blood pressure readings; mild morning dizziness on current dose.",
      authorizedRecords: [
        {
          id: "rec_101_a",
          title: "Comprehensive Metabolic Panel (CMP)",
          recordType: "lab_report",
          recordedAt: pastSlot2,
          summary: "Electrolytes and renal function within reference range.",
        },
        {
          id: "rec_101_b",
          title: "Prior Cardiology Follow-up Summary",
          recordType: "visit_summary",
          recordedAt: pastSlot1,
          summary: "Initiated low-dose antihypertensive therapy.",
        },
      ],
      statusHistory: [
        {
          id: "hist_1_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: pastSlot2,
          actor: "patient",
          note: "Appointment requested via patient portal.",
        },
        {
          id: "hist_1_2",
          fromStatus: "scheduled",
          toStatus: "confirmed",
          changedAt: pastSlot1,
          actor: "doctor",
          note: "Approved for virtual consultation.",
        },
      ],
      createdAt: pastSlot2,
      updatedAt: pastSlot1,
    },
    {
      id: `${doctorId}_apt_2`,
      patientId: "pat_synth_102",
      patientName: "Daniel Brooks",
      scheduledAt: slot2,
      durationMinutes: 30,
      mode: "video",
      status: "scheduled",
      reason: "Persistent seasonal allergies & sinus congestion",
      meetingUrl: "https://meet.healbytes.example/consult/hb-102-daniel",
      patient: {
        id: "pat_synth_102",
        fullName: "Daniel Brooks",
        age: 31,
        gender: "Male",
        phoneNumber: "+1 (555) 302-8821",
      },
      patientNotes:
        "Symptoms worsened over the last 10 days despite over-the-counter antihistamines.",
      authorizedRecords: [
        {
          id: "rec_102_a",
          title: "Allergy & Medication History",
          recordType: "prescription",
          recordedAt: pastSlot2,
          summary: "No known drug allergies documented.",
        },
      ],
      statusHistory: [
        {
          id: "hist_2_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: nowIso,
          actor: "patient",
          note: "Pending doctor review and approval.",
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${doctorId}_apt_3`,
      patientId: "pat_synth_103",
      patientName: "Nadia Chen",
      scheduledAt: slot1, // Intentional overlap with approved apt_1 to test double-booking prevention
      durationMinutes: 30,
      mode: "in_person",
      status: "scheduled",
      reason: "Annual preventive physical & lipid screening",
      patient: {
        id: "pat_synth_103",
        fullName: "Nadia Chen",
        age: 37,
        gender: "Female",
        phoneNumber: "+1 (555) 303-1944",
      },
      patientNotes:
        "Fasting lab work completed two days ago; requesting in-clinic review.",
      authorizedRecords: [
        {
          id: "rec_103_a",
          title: "Fasting Lipid Panel",
          recordType: "lab_report",
          recordedAt: pastSlot3,
          summary: "Lipid profile attached for annual checkup.",
        },
      ],
      statusHistory: [
        {
          id: "hist_3_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: nowIso,
          actor: "patient",
          note: "Requested slot overlaps an already approved booking.",
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${doctorId}_apt_4`,
      patientId: "pat_synth_104",
      patientName: "Omar Farooq",
      scheduledAt: slot3,
      durationMinutes: 30,
      mode: "in_person",
      status: "scheduled",
      reason: "Lower back strain assessment after physical therapy",
      patient: {
        id: "pat_synth_104",
        fullName: "Omar Farooq",
        age: 48,
        gender: "Male",
        phoneNumber: "+1 (555) 304-7752",
      },
      patientNotes:
        "Pain reduced significantly; seeking clearance to resume light exercise.",
      authorizedRecords: [
        {
          id: "rec_104_a",
          title: "Lumbar Spine X-Ray Summary",
          recordType: "imaging",
          recordedAt: pastSlot2,
          summary: "No acute fracture or significant disc space narrowing.",
        },
      ],
      statusHistory: [
        {
          id: "hist_4_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: nowIso,
          actor: "patient",
          note: "Awaiting confirmation.",
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${doctorId}_apt_5`,
      patientId: "pat_synth_105",
      patientName: "Sophia Alvarez",
      scheduledAt: slot4,
      durationMinutes: 30,
      mode: "in_person",
      status: "reschedule_requested",
      proposedRescheduleAt: buildRelativeWeekdayIso(4, 11, 0),
      statusReason: "Shifted to avoid overlapping lab rounds.",
      reason: "Thyroid panel follow-up",
      patient: {
        id: "pat_synth_105",
        fullName: "Sophia Alvarez",
        age: 29,
        gender: "Female",
        phoneNumber: "+1 (555) 305-6290",
      },
      authorizedRecords: [
        {
          id: "rec_105_a",
          title: "TSH & Free T4 Lab Results",
          recordType: "lab_report",
          recordedAt: pastSlot1,
          summary: "TSH trending toward normal range.",
        },
      ],
      statusHistory: [
        {
          id: "hist_5_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: pastSlot2,
          actor: "patient",
        },
        {
          id: "hist_5_2",
          fromStatus: "scheduled",
          toStatus: "reschedule_requested",
          changedAt: pastSlot3,
          actor: "doctor",
          note: "Proposed new weekday morning slot.",
        },
      ],
      createdAt: pastSlot2,
      updatedAt: pastSlot3,
    },
    {
      id: `${doctorId}_apt_6`,
      patientId: "pat_synth_106",
      patientName: "Liam O'Connor",
      scheduledAt: pastSlot1,
      durationMinutes: 30,
      mode: "video",
      status: "completed",
      reason: "Post-viral fatigue check-in",
      meetingUrl: "https://meet.healbytes.example/consult/hb-106-liam",
      patient: {
        id: "pat_synth_106",
        fullName: "Liam O'Connor",
        age: 35,
        gender: "Male",
      },
      authorizedRecords: [
        {
          id: "rec_106_a",
          title: "Consultation Visit Summary",
          recordType: "visit_summary",
          recordedAt: pastSlot1,
          summary: "Hydration, sleep hygiene, and CBC follow-up advised.",
        },
      ],
      statusHistory: [
        {
          id: "hist_6_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: pastSlot2,
          actor: "patient",
        },
        {
          id: "hist_6_2",
          fromStatus: "scheduled",
          toStatus: "confirmed",
          changedAt: pastSlot2,
          actor: "doctor",
        },
        {
          id: "hist_6_3",
          fromStatus: "confirmed",
          toStatus: "completed",
          changedAt: pastSlot1,
          actor: "doctor",
          note: "Consultation completed.",
        },
      ],
      createdAt: pastSlot2,
      updatedAt: pastSlot1,
    },
    {
      id: `${doctorId}_apt_7`,
      patientId: "pat_synth_107",
      patientName: "Hannah Kim",
      scheduledAt: pastSlot3,
      durationMinutes: 30,
      mode: "in_person",
      status: "cancelled",
      statusReason: "Patient requested cancellation due to travel conflict.",
      reason: "Travel immunization consultation",
      patient: {
        id: "pat_synth_107",
        fullName: "Hannah Kim",
        age: 26,
        gender: "Female",
      },
      authorizedRecords: [],
      statusHistory: [
        {
          id: "hist_7_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: pastSlot2,
          actor: "patient",
        },
        {
          id: "hist_7_2",
          fromStatus: "scheduled",
          toStatus: "cancelled",
          changedAt: pastSlot3,
          actor: "doctor",
          note: "Cancelled upon patient travel notice.",
        },
      ],
      createdAt: pastSlot2,
      updatedAt: pastSlot3,
    },
    {
      id: `${doctorId}_apt_8`,
      patientId: "pat_synth_108",
      patientName: "Victor Mensah",
      scheduledAt: pastSlot2,
      durationMinutes: 30,
      mode: "video",
      status: "rejected",
      statusReason: "Specialty referral required for surgical evaluation.",
      reason: "Orthopedic surgical clearance consultation",
      patient: {
        id: "pat_synth_108",
        fullName: "Victor Mensah",
        age: 54,
        gender: "Male",
      },
      authorizedRecords: [],
      statusHistory: [
        {
          id: "hist_8_1",
          fromStatus: null,
          toStatus: "scheduled",
          changedAt: pastSlot2,
          actor: "patient",
        },
        {
          id: "hist_8_2",
          fromStatus: "scheduled",
          toStatus: "rejected",
          changedAt: pastSlot2,
          actor: "doctor",
          note: "Referred to orthopedic specialist.",
        },
      ],
      createdAt: pastSlot2,
      updatedAt: pastSlot2,
    },
  ];
}

function readAllMockAppointments(): Record<string, DoctorAppointment[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MOCK_APPOINTMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DoctorAppointment[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllMockAppointments(
  map: Record<string, DoctorAppointment[]>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOCK_APPOINTMENTS_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

function resolveMockDoctorId(token?: string): string {
  const doctorId = extractDoctorIdFromMockToken(token);
  const accounts = readMockDoctorAccounts();
  const exists = doctorId && accounts.some((a) => a.profile.id === doctorId);

  if (!doctorId || !exists) {
    throw new ApiClientError(
      {
        message: "Your session has expired. Please sign in again.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  return doctorId;
}

function getOrSeedDoctorAppointments(doctorId: string): {
  all: Record<string, DoctorAppointment[]>;
  list: DoctorAppointment[];
} {
  const all = readAllMockAppointments();
  if (!all[doctorId] || all[doctorId].length === 0) {
    const seeded = createSeededMockAppointments(doctorId);
    const updated = { ...all, [doctorId]: seeded };
    writeAllMockAppointments(updated);
    return { all: updated, list: seeded };
  }
  return { all, list: all[doctorId] };
}

function assertTransition(
  current: DoctorAppointment,
  targetStatus: AppointmentStatus
): void {
  if (!canTransitionAppointmentStatus(current.status, targetStatus)) {
    throw new ApiClientError(
      {
        message: `Invalid appointment status transition from "${current.status}" to "${targetStatus}".`,
        code: "INVALID_STATUS_TRANSITION",
        statusCode: 409,
      },
      409
    );
  }
}

function saveUpdatedAppointment(
  doctorId: string,
  all: Record<string, DoctorAppointment[]>,
  list: DoctorAppointment[],
  updated: DoctorAppointment
): DoctorAppointment {
  const nextList = list.map((item) =>
    item.id === updated.id ? updated : item
  );
  writeAllMockAppointments({
    ...all,
    [doctorId]: nextList,
  });
  return updated;
}

function mockNotificationNotice(actionLabel: string): string {
  return `${actionLabel} (Mock mode: no external email or notification was sent; Member 3's notification API will dispatch in production.)`;
}

/**
 * TEMPORARY MOCK ADAPTER:
 * Persists synthetic doctor appointments locally and enforces all transition,
 * availability, and double-booking business rules for frontend testing.
 */
export const mockDoctorAppointmentsAdapter: DoctorAppointmentsAdapter = {
  async listAppointments(
    params?: ListDoctorAppointmentsParams,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>> {
    await mockDelay(300);
    const doctorId = resolveMockDoctorId(token);
    const { list } = getOrSeedDoctorAppointments(doctorId);
    const filtered = params
      ? filterDoctorAppointments(list, {
          filter: params.filter,
          date: params.date,
          search: params.search,
        })
      : filterDoctorAppointments(list, {});

    return {
      success: true,
      data: filtered,
    };
  },

  async getAppointmentById(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>> {
    await mockDelay(200);
    const doctorId = resolveMockDoctorId(token);
    const { list } = getOrSeedDoctorAppointments(doctorId);
    const found = list.find((a) => a.id === appointmentId);

    if (!found) {
      throw new ApiClientError(
        {
          message: "Appointment not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    return {
      success: true,
      data: found,
    };
  },

  async approveAppointment(
    appointmentId: string,
    availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(350);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    assertTransition(current, "confirmed");

    const targetIso =
      current.status === "reschedule_requested" && current.proposedRescheduleAt
        ? current.proposedRescheduleAt
        : current.scheduledAt;

    const slotError = validateSlotForApprovalOrReschedule(
      current.id,
      targetIso,
      current.durationMinutes,
      list,
      availability
    );

    if (slotError) {
      throw new ApiClientError(
        {
          message: slotError,
          code: "SLOT_UNAVAILABLE_OR_CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      scheduledAt: targetIso,
      proposedRescheduleAt: undefined,
      status: "confirmed",
      statusReason: undefined,
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "confirmed",
          changedAt: nowIso,
          actor: "doctor",
          note: "Approved by doctor after availability verification.",
        },
      ],
    });

    return {
      success: true,
      message: "Appointment approved.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice: mockNotificationNotice("Appointment approved."),
      },
    };
  },

  async rejectAppointment(
    appointmentId: string,
    payload: RejectAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(350);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    const reasonError = validateOptionalReason(payload.reason);
    if (reasonError) {
      throw new ApiClientError(
        { message: reasonError, code: "VALIDATION_ERROR", statusCode: 422 },
        422
      );
    }

    assertTransition(current, "rejected");

    const nowIso = new Date().toISOString();
    const trimmedReason = payload.reason?.trim() || undefined;
    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      status: "rejected",
      statusReason: trimmedReason,
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "rejected",
          changedAt: nowIso,
          actor: "doctor",
          note: trimmedReason || "Request rejected by doctor.",
        },
      ],
    });

    return {
      success: true,
      message: "Appointment request rejected.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice: mockNotificationNotice(
          "Appointment request rejected."
        ),
      },
    };
  },

  async requestReschedule(
    appointmentId: string,
    payload: RescheduleAppointmentRequest,
    availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(350);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    assertTransition(current, "reschedule_requested");

    const validation = validateRescheduleProposal(
      current,
      payload.proposedAt,
      payload.reason,
      list,
      availability
    );

    if (validation.proposedAtError || validation.reasonError) {
      throw new ApiClientError(
        {
          message:
            validation.proposedAtError ||
            validation.reasonError ||
            "Invalid reschedule request.",
          code: "VALIDATION_ERROR",
          statusCode: 422,
        },
        422
      );
    }

    const nowIso = new Date().toISOString();
    const proposedIso = new Date(payload.proposedAt).toISOString();
    const trimmedReason = payload.reason?.trim() || undefined;

    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      status: "reschedule_requested",
      proposedRescheduleAt: proposedIso,
      statusReason: trimmedReason,
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "reschedule_requested",
          changedAt: nowIso,
          actor: "doctor",
          note:
            trimmedReason ||
            `Doctor proposed rescheduling to ${proposedIso}.`,
        },
      ],
    });

    return {
      success: true,
      message: "Reschedule request recorded.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice: mockNotificationNotice(
          "Reschedule proposal saved."
        ),
      },
    };
  },

  async startConsultation(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(300);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    if (
      (current.mode !== "video" && current.mode !== "audio") ||
      !current.meetingUrl
    ) {
      throw new ApiClientError(
        {
          message:
            "A virtual consultation link is only available for approved video or audio appointments.",
          code: "MEETING_LINK_UNAVAILABLE",
          statusCode: 422,
        },
        422
      );
    }

    assertTransition(current, "in_progress");

    const nowIso = new Date().toISOString();
    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      status: "in_progress",
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "in_progress",
          changedAt: nowIso,
          actor: "doctor",
          note: "Virtual consultation started.",
        },
      ],
    });

    return {
      success: true,
      message: "Virtual consultation started.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice:
          "Consultation started in mock mode; meeting link opened.",
      },
    };
  },

  async completeAppointment(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(300);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    assertTransition(current, "completed");

    const nowIso = new Date().toISOString();
    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      status: "completed",
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "completed",
          changedAt: nowIso,
          actor: "doctor",
          note: "Marked completed by doctor.",
        },
      ],
    });

    return {
      success: true,
      message: "Appointment marked as completed.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice: mockNotificationNotice(
          "Appointment marked as completed."
        ),
      },
    };
  },

  async cancelAppointment(
    appointmentId: string,
    payload: CancelAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    await mockDelay(350);
    const doctorId = resolveMockDoctorId(token);
    const { all, list } = getOrSeedDoctorAppointments(doctorId);
    const current = list.find((a) => a.id === appointmentId);

    if (!current) {
      throw new ApiClientError(
        { message: "Appointment not found.", code: "NOT_FOUND", statusCode: 404 },
        404
      );
    }

    const reasonError = validateOptionalReason(payload.reason);
    if (reasonError) {
      throw new ApiClientError(
        { message: reasonError, code: "VALIDATION_ERROR", statusCode: 422 },
        422
      );
    }

    assertTransition(current, "cancelled");

    const nowIso = new Date().toISOString();
    const trimmedReason = payload.reason?.trim() || undefined;
    const updated: DoctorAppointment = saveUpdatedAppointment(doctorId, all, list, {
      ...current,
      status: "cancelled",
      statusReason: trimmedReason,
      updatedAt: nowIso,
      statusHistory: [
        ...current.statusHistory,
        {
          id: `hist_${Date.now()}`,
          fromStatus: current.status,
          toStatus: "cancelled",
          changedAt: nowIso,
          actor: "doctor",
          note: trimmedReason || "Cancelled by doctor.",
        },
      ],
    });

    return {
      success: true,
      message: "Appointment cancelled.",
      data: {
        appointment: updated,
        notificationDispatched: false,
        notificationNotice: mockNotificationNotice("Appointment cancelled."),
      },
    };
  },
};
