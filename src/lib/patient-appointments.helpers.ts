import {
  getReferenceDateAndTime,
  normalizeClockTime,
  parseIsoDateOnly,
  selectUpcomingAppointments,
  TERMINAL_PATIENT_APPOINTMENT_STATUSES,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientAppointment,
  PatientAppointmentCancelRequest,
  PatientAppointmentCategory,
  PatientAppointmentFilterOptions,
  PatientAppointmentRescheduleRequest,
  PatientAppointmentStatus,
} from "@/types";

export const PATIENT_APPOINTMENT_REASON_MAX_LENGTH = 500;

export const PATIENT_CANCELLABLE_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>([
    "PENDING",
    "APPROVED",
    "RESCHEDULE_REQUESTED",
    "RESCHEDULED",
  ]);

export const PATIENT_RESCHEDULABLE_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>([
    "APPROVED",
    "RESCHEDULE_REQUESTED",
    "RESCHEDULED",
  ]);

export const PATIENT_MEETING_ALLOWED_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>(["APPROVED", "IN_PROGRESS", "RESCHEDULED"]);

export const COMPLETED_PATIENT_APPOINTMENT_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>(["COMPLETED"]);

export const CANCELLED_OR_REJECTED_PATIENT_APPOINTMENT_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>(["CANCELLED", "REJECTED"]);

export interface CancelValidationResult {
  valid: boolean;
  reasonError?: string;
}

export interface RescheduleValidationResult {
  valid: boolean;
  formError?: string;
  slotError?: string;
  dateError?: string;
  timeError?: string;
  reasonError?: string;
}

function compareAppointmentsChronological(
  a: PatientAppointment,
  b: PatientAppointment,
  direction: "asc" | "desc" = "asc"
): number {
  const dateCompare = a.appointmentDate.localeCompare(b.appointmentDate);
  if (dateCompare !== 0) {
    return direction === "asc" ? dateCompare : -dateCompare;
  }

  const aStart = normalizeClockTime(a.startTime) ?? a.startTime;
  const bStart = normalizeClockTime(b.startTime) ?? b.startTime;
  const timeCompare = aStart.localeCompare(bStart);
  if (timeCompare !== 0) {
    return direction === "asc" ? timeCompare : -timeCompare;
  }

  return direction === "asc" ? a.id - b.id : b.id - a.id;
}

/**
 * Returns a new deterministically sorted copy of appointments by date, start time, and ID.
 */
export function sortAppointmentsChronologically(
  appointments: readonly PatientAppointment[],
  direction: "asc" | "desc" = "asc"
): PatientAppointment[] {
  return [...appointments].sort((a, b) =>
    compareAppointmentsChronological(a, b, direction)
  );
}

/**
 * Validates that a virtual meeting URL uses a safe HTTP(S) scheme.
 */
export function isSafeAppointmentMeetingUrl(
  url: string | null | undefined
): url is string {
  if (typeof url !== "string" || !url.trim()) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Terminal states (`REJECTED`, `CANCELLED`, `COMPLETED`) cannot be cancelled.
 */
export function canCancelAppointment(
  appointment: Pick<PatientAppointment, "status">
): boolean {
  return (
    !TERMINAL_PATIENT_APPOINTMENT_STATUSES.has(appointment.status) &&
    PATIENT_CANCELLABLE_STATUSES.has(appointment.status)
  );
}

/**
 * Only `APPROVED`, `RESCHEDULE_REQUESTED`, and `RESCHEDULED` appointments may be rescheduled.
 * `PENDING` and terminal appointments cannot be rescheduled per backend transition rules.
 */
export function canRescheduleAppointment(
  appointment: Pick<PatientAppointment, "status">
): boolean {
  return (
    !TERMINAL_PATIENT_APPOINTMENT_STATUSES.has(appointment.status) &&
    PATIENT_RESCHEDULABLE_STATUSES.has(appointment.status)
  );
}

/**
 * Virtual meeting links are exposed only for VIRTUAL appointments in APPROVED or RESCHEDULED status
 * with a valid HTTP(S) URL.
 */
export function canJoinAppointmentMeeting(
  appointment: Pick<
    PatientAppointment,
    "consultationType" | "status" | "meetingLink"
  >
): boolean {
  return (
    appointment.consultationType === "VIRTUAL" &&
    PATIENT_MEETING_ALLOWED_STATUSES.has(appointment.status) &&
    isSafeAppointmentMeetingUrl(appointment.meetingLink)
  );
}

export function selectCompletedAppointments(
  appointments: readonly PatientAppointment[]
): PatientAppointment[] {
  return sortAppointmentsChronologically(
    appointments.filter((appt) =>
      COMPLETED_PATIENT_APPOINTMENT_STATUSES.has(appt.status)
    ),
    "desc"
  );
}

export function selectCancelledAndRejectedAppointments(
  appointments: readonly PatientAppointment[]
): PatientAppointment[] {
  return sortAppointmentsChronologically(
    appointments.filter((appt) =>
      CANCELLED_OR_REJECTED_PATIENT_APPOINTMENT_STATUSES.has(appt.status)
    ),
    "desc"
  );
}

export function selectAppointmentsByCategory(
  appointments: readonly PatientAppointment[],
  category: PatientAppointmentCategory = "all",
  options: {
    now?: Date | string;
    timeZone?: string;
    sortDirection?: "asc" | "desc";
  } = {}
): PatientAppointment[] {
  switch (category) {
    case "upcoming": {
      const upcoming = selectUpcomingAppointments(appointments, {
        now: options.now,
        timeZone: options.timeZone,
      });
      return options.sortDirection === "desc"
        ? sortAppointmentsChronologically(upcoming, "desc")
        : upcoming;
    }
    case "completed": {
      const completed = selectCompletedAppointments(appointments);
      return options.sortDirection === "asc"
        ? sortAppointmentsChronologically(completed, "asc")
        : completed;
    }
    case "cancelled_rejected": {
      const closed = selectCancelledAndRejectedAppointments(appointments);
      return options.sortDirection === "asc"
        ? sortAppointmentsChronologically(closed, "asc")
        : closed;
    }
    case "all":
    default:
      return sortAppointmentsChronologically(
        appointments,
        options.sortDirection ?? "desc"
      );
  }
}

/**
 * Filters and sorts patient appointments by category, status, consultation type,
 * exact calendar date (`YYYY-MM-DD`), and search query (doctor name or reason for visit).
 */
export function filterPatientAppointments(
  appointments: readonly PatientAppointment[],
  options: PatientAppointmentFilterOptions = {}
): PatientAppointment[] {
  const {
    category = "all",
    status = "ALL",
    consultationType = "ALL",
    search = "",
    date = "",
    now,
    timeZone,
    sortDirection,
  } = options;

  const baseList = selectAppointmentsByCategory(appointments, category, {
    now,
    timeZone,
    sortDirection,
  });

  const normalizedSearch = search.trim().toLowerCase();
  const trimmedDate = date.trim();

  return baseList.filter((appointment) => {
    if (status !== "ALL" && appointment.status !== status) {
      return false;
    }

    if (
      consultationType !== "ALL" &&
      appointment.consultationType !== consultationType
    ) {
      return false;
    }

    if (trimmedDate) {
      if (appointment.appointmentDate !== trimmedDate) {
        return false;
      }
    }

    if (normalizedSearch) {
      const doctorName = (appointment.doctor?.fullName ?? "").toLowerCase();
      const reason = (appointment.reasonForVisit ?? "").toLowerCase();
      if (
        !doctorName.includes(normalizedSearch) &&
        !reason.includes(normalizedSearch)
      ) {
        return false;
      }
    }

    return true;
  });
}

export function validateCancelAppointmentRequest(
  payload?: PatientAppointmentCancelRequest
): CancelValidationResult {
  const reason = payload?.reason;
  if (typeof reason === "string") {
    const trimmed = reason.trim();
    if (trimmed.length > PATIENT_APPOINTMENT_REASON_MAX_LENGTH) {
      return {
        valid: false,
        reasonError: `Cancellation reason must not exceed ${PATIENT_APPOINTMENT_REASON_MAX_LENGTH} characters.`,
      };
    }
  }
  return { valid: true };
}

export function validateRescheduleAppointmentRequest(
  payload: PatientAppointmentRescheduleRequest,
  options: { now?: Date | string; timeZone?: string } = {}
): RescheduleValidationResult {
  const result: RescheduleValidationResult = { valid: true };

  if (typeof payload.reason === "string") {
    if (payload.reason.trim().length > PATIENT_APPOINTMENT_REASON_MAX_LENGTH) {
      result.reasonError = `Reschedule reason must not exceed ${PATIENT_APPOINTMENT_REASON_MAX_LENGTH} characters.`;
    }
  }

  if (payload.newSlotId !== undefined) {
    if (!Number.isInteger(payload.newSlotId) || payload.newSlotId <= 0) {
      result.slotError = "Select a valid available time slot.";
    }
  } else {
    const rawDate = payload.rescheduleRequestedDate?.trim() ?? "";
    const rawTime = payload.rescheduleRequestedTime?.trim() ?? "";

    if (!rawDate && !rawTime) {
      result.formError =
        "Select an available slot or provide both a preferred date and time.";
    } else {
      const dateParts = rawDate ? parseIsoDateOnly(rawDate) : null;
      if (!rawDate) {
        result.dateError = "Preferred date is required.";
      } else if (!dateParts) {
        result.dateError = "Enter a valid calendar date (YYYY-MM-DD).";
      }

      const normalizedTime = rawTime ? normalizeClockTime(rawTime) : null;
      if (!rawTime) {
        result.timeError = "Preferred time is required.";
      } else if (!normalizedTime) {
        result.timeError = "Enter a valid time (HH:MM).";
      }

      if (dateParts) {
        const reference = getReferenceDateAndTime(
          options.now ?? new Date(),
          options.timeZone
        );
        if (reference) {
          if (rawDate < reference.date) {
            result.dateError = "Cannot reschedule to a past date.";
          } else if (
            rawDate === reference.date &&
            normalizedTime &&
            normalizedTime <= reference.time
          ) {
            result.timeError =
              "Cannot reschedule to a time that has already passed today.";
          }
        }
      }
    }
  }

  result.valid = !(
    result.formError ||
    result.slotError ||
    result.dateError ||
    result.timeError ||
    result.reasonError
  );

  return result;
}
