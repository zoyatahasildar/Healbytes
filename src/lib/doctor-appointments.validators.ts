import { env } from "./env";
import {
  formatMinutesToTime,
  getDayOfWeekFromIsoDate,
  isValidIsoDate,
  parseTimeToMinutes,
} from "./doctor-availability.validators";
import type {
  AppointmentFilterTab,
  AppointmentOverviewMetrics,
  AppointmentStatus,
  DoctorAppointment,
  DoctorAvailabilityConfig,
  TimeInterval,
} from "@/types";

/**
 * Strict state machine defining allowed transitions from each status.
 * Terminal states ("completed", "cancelled", "rejected") permit no transitions.
 */
export const ALLOWED_APPOINTMENT_TRANSITIONS: Record<
  AppointmentStatus,
  readonly AppointmentStatus[]
> = {
  scheduled: ["confirmed", "rejected", "reschedule_requested", "cancelled"],
  confirmed: ["in_progress", "completed", "reschedule_requested", "cancelled"],
  in_progress: ["completed", "cancelled"],
  reschedule_requested: [
    "confirmed",
    "rescheduled",
    "reschedule_requested",
    "rejected",
    "cancelled",
  ],
  rescheduled: ["confirmed", "completed", "reschedule_requested", "cancelled"],
  completed: [],
  cancelled: [],
  rejected: [],
};

export function isTerminalAppointmentStatus(
  status: AppointmentStatus
): boolean {
  return (
    status === "completed" ||
    status === "cancelled" ||
    status === "rejected"
  );
}

export function canTransitionAppointmentStatus(
  fromStatus: AppointmentStatus,
  toStatus: AppointmentStatus
): boolean {
  return ALLOWED_APPOINTMENT_TRANSITIONS[fromStatus].includes(toStatus);
}

export function isValidMeetingUrl(url?: string): boolean {
  if (!url || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getAllowedAppointmentActions(appointment: DoctorAppointment) {
  const { status, mode, meetingUrl } = appointment;
  const isVirtual = mode === "video" || mode === "audio";

  if (!env.useMockAuth) {
    return {
      canApprove:
        status === "scheduled" ||
        status === "reschedule_requested" ||
        status === "rescheduled",
      canReject: status === "scheduled" || status === "reschedule_requested",
      canReschedule: status === "confirmed" || status === "rescheduled",
      canStartConsultation: false,
      canJoinMeeting:
        (status === "confirmed" || status === "rescheduled") &&
        isVirtual &&
        isValidMeetingUrl(meetingUrl),
      canComplete: status === "confirmed" || status === "rescheduled",
      canCancel:
        status === "scheduled" ||
        status === "confirmed" ||
        status === "reschedule_requested" ||
        status === "rescheduled",
    };
  }

  return {
    canApprove: canTransitionAppointmentStatus(status, "confirmed"),
    canReject: canTransitionAppointmentStatus(status, "rejected"),
    canReschedule: canTransitionAppointmentStatus(
      status,
      "reschedule_requested"
    ),
    canStartConsultation:
      canTransitionAppointmentStatus(status, "in_progress") &&
      isVirtual &&
      Boolean(meetingUrl),
    canJoinMeeting: false,
    canComplete: canTransitionAppointmentStatus(status, "completed"),
    canCancel: canTransitionAppointmentStatus(status, "cancelled"),
  };
}

export function getAppointmentTimeRangeMs(
  scheduledAt: string,
  durationMinutes: number
): { startMs: number; endMs: number } | null {
  const startMs = new Date(scheduledAt).getTime();
  if (Number.isNaN(startMs) || durationMinutes <= 0) return null;
  return {
    startMs,
    endMs: startMs + durationMinutes * 60_000,
  };
}

/**
 * Checks whether a candidate appointment time overlaps any existing
 * approved ("confirmed") or active ("in_progress") appointment.
 */
export function findConflictingAppointment(
  candidateId: string,
  candidateScheduledAt: string,
  candidateDurationMinutes: number,
  allAppointments: DoctorAppointment[]
): DoctorAppointment | null {
  const candidateRange = getAppointmentTimeRangeMs(
    candidateScheduledAt,
    candidateDurationMinutes
  );
  if (!candidateRange) return null;

  for (const existing of allAppointments) {
    if (existing.id === candidateId) continue;
    if (
      existing.status !== "confirmed" &&
      existing.status !== "in_progress" &&
      existing.status !== "rescheduled"
    ) {
      continue;
    }

    const existingRange = getAppointmentTimeRangeMs(
      existing.scheduledAt,
      existing.durationMinutes
    );
    if (!existingRange) continue;

    if (
      candidateRange.startMs < existingRange.endMs &&
      candidateRange.endMs > existingRange.startMs
    ) {
      return existing;
    }
  }

  return null;
}

function getDateAndMinutesInTimezone(
  isoDateTime: string,
  timezone?: string
): { date: string; minutes: number } | null {
  const dateObj = new Date(isoDateTime);
  if (Number.isNaN(dateObj.getTime())) return null;

  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(dateObj);

    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }

    const date = `${map.year}-${map.month}-${map.day}`;
    const hour = Number(map.hour === "24" ? "0" : map.hour);
    const minute = Number(map.minute);
    if (!isValidIsoDate(date) || Number.isNaN(hour) || Number.isNaN(minute)) {
      return null;
    }
    return { date, minutes: hour * 60 + minute };
  } catch {
    return null;
  }
}

function slotFitsInSchedule(
  startMinutes: number,
  durationMinutes: number,
  workingIntervals: TimeInterval[],
  breaks: TimeInterval[]
): boolean {
  const endMinutes = startMinutes + durationMinutes;

  const inWorkingShift = workingIntervals.some((w) => {
    const wStart = parseTimeToMinutes(w.startTime);
    const wEnd = parseTimeToMinutes(w.endTime);
    return (
      wStart !== null &&
      wEnd !== null &&
      startMinutes >= wStart &&
      endMinutes <= wEnd
    );
  });

  if (!inWorkingShift) return false;

  const hitsBreak = breaks.some((b) => {
    const bStart = parseTimeToMinutes(b.startTime);
    const bEnd = parseTimeToMinutes(b.endTime);
    return (
      bStart !== null &&
      bEnd !== null &&
      startMinutes < bEnd &&
      endMinutes > bStart
    );
  });

  return !hitsBreak;
}

/**
 * Validates whether a target appointment datetime falls within the doctor's
 * configured availability (leave dates, overrides, weekly shifts, and breaks)
 * and does not double-book another approved/in-progress appointment.
 */
export function validateSlotForApprovalOrReschedule(
  appointmentId: string,
  targetIsoDateTime: string,
  durationMinutes: number,
  allAppointments: DoctorAppointment[],
  availability?: DoctorAvailabilityConfig | null
): string | null {
  const conflict = findConflictingAppointment(
    appointmentId,
    targetIsoDateTime,
    durationMinutes,
    allAppointments
  );

  if (conflict) {
    return `Double-booking prevented: overlaps with an approved appointment for ${conflict.patientName}.`;
  }

  if (!availability) {
    return null;
  }

  const localSlot = getDateAndMinutesInTimezone(
    targetIsoDateTime,
    availability.timezone
  );
  if (!localSlot) {
    return "Appointment date and time could not be resolved against your clinic timezone.";
  }

  const leaveEntry = availability.unavailableDates.find(
    (entry) => entry.date === localSlot.date
  );
  if (leaveEntry) {
    return `Cannot approve or schedule on ${localSlot.date}: marked as unavailable / leave${leaveEntry.reason ? ` (${leaveEntry.reason})` : ""}.`;
  }

  const override = availability.dateOverrides.find(
    (entry) => entry.date === localSlot.date
  );

  if (override) {
    const fitsOverride = slotFitsInSchedule(
      localSlot.minutes,
      durationMinutes,
      override.workingIntervals,
      override.breaks
    );
    if (!fitsOverride) {
      return `Time (${formatMinutesToTime(localSlot.minutes)}) falls outside your date override working hours on ${localSlot.date}.`;
    }
    return null;
  }

  const dayKey = getDayOfWeekFromIsoDate(localSlot.date);
  const dayConfig = availability.weeklySchedule.find((d) => d.day === dayKey);
  if (!dayConfig || !dayConfig.enabled) {
    return `Cannot approve on ${localSlot.date}: ${dayKey ?? "this day"} is disabled in your weekly availability.`;
  }

  const fitsWeekly = slotFitsInSchedule(
    localSlot.minutes,
    durationMinutes,
    dayConfig.workingIntervals,
    dayConfig.breaks
  );
  if (!fitsWeekly) {
    return `Time (${formatMinutesToTime(localSlot.minutes)}) falls outside your active working hours or during a scheduled break.`;
  }

  return null;
}

export function validateRescheduleProposal(
  appointment: DoctorAppointment,
  proposedAt: string,
  reason: string | undefined,
  allAppointments: DoctorAppointment[],
  availability?: DoctorAvailabilityConfig | null
): { proposedAtError?: string; reasonError?: string } {
  const errors: { proposedAtError?: string; reasonError?: string } = {};

  if (!proposedAt.trim()) {
    errors.proposedAtError = "Select a proposed date and time.";
  } else {
    const proposedMs = new Date(proposedAt).getTime();
    if (Number.isNaN(proposedMs)) {
      errors.proposedAtError = "Enter a valid date and time.";
    } else if (proposedMs <= Date.now()) {
      errors.proposedAtError = "Proposed reschedule time must be in the future.";
    } else {
      const slotError = validateSlotForApprovalOrReschedule(
        appointment.id,
        new Date(proposedMs).toISOString(),
        appointment.durationMinutes,
        allAppointments,
        availability
      );
      if (slotError) {
        errors.proposedAtError = slotError;
      }
    }
  }

  if (reason && reason.trim().length > 500) {
    errors.reasonError = "Reason must not exceed 500 characters.";
  }

  return errors;
}

export function validateOptionalReason(reason?: string): string | undefined {
  if (reason && reason.trim().length > 500) {
    return "Reason must not exceed 500 characters.";
  }
  return undefined;
}

export function matchesAppointmentFilter(
  appointment: DoctorAppointment,
  filter: AppointmentFilterTab,
  nowMs = Date.now()
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "pending":
      return appointment.status === "scheduled";
    case "approved":
      return (
        appointment.status === "confirmed" ||
        appointment.status === "in_progress" ||
        appointment.status === "rescheduled"
      );
    case "upcoming": {
      const startMs = new Date(appointment.scheduledAt).getTime();
      return (
        !isTerminalAppointmentStatus(appointment.status) &&
        !Number.isNaN(startMs) &&
        startMs >= nowMs
      );
    }
    case "completed":
      return appointment.status === "completed";
    case "cancelled":
      return appointment.status === "cancelled";
    case "rejected":
      return appointment.status === "rejected";
  }
}

export function filterDoctorAppointments(
  appointments: DoctorAppointment[],
  options: {
    filter?: AppointmentFilterTab;
    date?: string;
    search?: string;
  },
  timezone?: string
): DoctorAppointment[] {
  const filter = options.filter ?? "all";
  const dateFilter = options.date?.trim() ?? "";
  const searchQuery = options.search?.trim().toLowerCase() ?? "";
  const nowMs = Date.now();

  return appointments
    .filter((appt) => {
      if (!matchesAppointmentFilter(appt, filter, nowMs)) {
        return false;
      }

      if (dateFilter) {
        if (appt.appointmentDate) {
          if (appt.appointmentDate !== dateFilter) {
            return false;
          }
        } else {
          const local = getDateAndMinutesInTimezone(appt.scheduledAt, timezone);
          if (!local || local.date !== dateFilter) {
            return false;
          }
        }
      }

      if (searchQuery) {
        const nameMatch = appt.patientName
          .toLowerCase()
          .includes(searchQuery);
        const reasonMatch = (appt.reason ?? "")
          .toLowerCase()
          .includes(searchQuery);
        if (!nameMatch && !reasonMatch) {
          return false;
        }
      }

      return true;
    })
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
    );
}

export function computeAppointmentMetrics(
  appointments: DoctorAppointment[]
): AppointmentOverviewMetrics {
  const nowMs = Date.now();
  return {
    total: appointments.length,
    pending: appointments.filter((a) => a.status === "scheduled").length,
    upcoming: appointments.filter((a) =>
      matchesAppointmentFilter(a, "upcoming", nowMs)
    ).length,
    completed: appointments.filter((a) => a.status === "completed").length,
  };
}
