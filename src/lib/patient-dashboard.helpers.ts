import type {
  PatientAppointmentStatus,
  PatientConversationPreview,
  PatientDashboardAppointment,
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientNotification,
  PatientProfile,
} from "@/types";

export const UPCOMING_PATIENT_APPOINTMENT_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>([
    "PENDING",
    "APPROVED",
    "IN_PROGRESS",
    "RESCHEDULE_REQUESTED",
    "RESCHEDULED",
  ]);

export const TERMINAL_PATIENT_APPOINTMENT_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set<PatientAppointmentStatus>(["COMPLETED", "CANCELLED", "REJECTED"]);

export type PatientProfileCompletenessField =
  | "fullName"
  | "email"
  | "phoneNumber"
  | "dateOfBirth"
  | "gender"
  | "bloodGroup"
  | "address"
  | "emergencyContact";

const PROFILE_COMPLETENESS_FIELDS: readonly PatientProfileCompletenessField[] =
  [
    "fullName",
    "email",
    "phoneNumber",
    "dateOfBirth",
    "gender",
    "bloodGroup",
    "address",
    "emergencyContact",
  ];

export interface PatientProfileCompleteness {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: PatientProfileCompletenessField[];
  isComplete: boolean;
}

export interface SelectAppointmentsOptions {
  /**
   * Explicit client-side reference date/time (`Date`, ISO timestamp, or `YYYY-MM-DD`).
   * Omit during SSR to filter purely by status and avoid hydration mismatches.
   */
  now?: Date | string;
  timeZone?: string;
  limit?: number;
}

export interface SelectRecentAppointmentsOptions extends SelectAppointmentsOptions {
  includeCancelledOrRejected?: boolean;
}

export interface IsoDateParts {
  year: number;
  month: number;
  day: number;
}

/**
 * Parses a date-only `YYYY-MM-DD` string (or leading `YYYY-MM-DD` portion)
 * and validates calendar bounds without timezone conversion.
 */
export function parseIsoDateOnly(value: string): IsoDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Normalizes a backend time string (`HH:MM` or `HH:MM:SS`) into `HH:MM:SS`.
 */
export function normalizeClockTime(value: string): string | null {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;

  if (
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Extracts deterministic calendar `YYYY-MM-DD` and `HH:MM:SS` from a reference value.
 * Date-only strings stay anchored to their literal calendar day without shifting across timezones.
 */
export function getReferenceDateAndTime(
  reference: Date | string,
  timeZone?: string
): { date: string; time: string } | null {
  if (typeof reference === "string") {
    const trimmed = reference.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parts = parseIsoDateOnly(trimmed);
      return parts ? { date: trimmed, time: "00:00:00" } : null;
    }
  }

  const parsedDate =
    reference instanceof Date ? reference : new Date(reference);
  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(parsedDate);

    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== "literal") {
        map[part.type] = part.value;
      }
    }

    const hour = map.hour === "24" ? "00" : map.hour;
    if (map.year && map.month && map.day && hour && map.minute && map.second) {
      return {
        date: `${map.year}-${map.month}-${map.day}`,
        time: `${hour}:${map.minute}:${map.second}`,
      };
    }
  } catch {
    // Fall back to local calendar accessors if an invalid timeZone is passed.
  }

  const year = parsedDate.getFullYear();
  const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
  const day = String(parsedDate.getDate()).padStart(2, "0");
  const hours = String(parsedDate.getHours()).padStart(2, "0");
  const minutes = String(parsedDate.getMinutes()).padStart(2, "0");
  const seconds = String(parsedDate.getSeconds()).padStart(2, "0");

  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}:${seconds}`,
  };
}

/**
 * Formats a `YYYY-MM-DD` date-only value consistently in UTC so SSR and client
 * rendering always produce identical output.
 */
export function formatDateOnlyConsistent(
  dateValue: string,
  options: { includeWeekday?: boolean; includeYear?: boolean } = {}
): string {
  const parts = parseIsoDateOnly(dateValue);
  if (!parts) {
    return dateValue;
  }

  const utcMidday = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)
  );

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: options.includeWeekday ? "short" : undefined,
    month: "short",
    day: "numeric",
    year: options.includeYear ? "numeric" : undefined,
  }).format(utcMidday);
}

/**
 * Formats a `HH:MM` or `HH:MM:SS` wall-clock time string into `h:mm AM/PM`
 * without constructing timezone-dependent `Date` objects.
 */
export function formatClockTime(timeValue: string): string {
  const normalized = normalizeClockTime(timeValue);
  if (!normalized) {
    return timeValue;
  }

  const [hoursStr, minutesStr] = normalized.split(":");
  const hours24 = Number(hoursStr);
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;

  return `${hours12}:${minutesStr} ${period}`;
}

function compareAppointmentScheduleAsc(
  a: PatientDashboardAppointment,
  b: PatientDashboardAppointment
): number {
  const dateCompare = a.appointmentDate.localeCompare(b.appointmentDate);
  if (dateCompare !== 0) return dateCompare;

  const aStart = normalizeClockTime(a.startTime) ?? a.startTime;
  const bStart = normalizeClockTime(b.startTime) ?? b.startTime;
  const timeCompare = aStart.localeCompare(bStart);
  if (timeCompare !== 0) return timeCompare;

  return a.id - b.id;
}

function compareTimestampDesc(aIso: string, bIso: string, aId: number, bId: number): number {
  const aTime = Date.parse(aIso);
  const bTime = Date.parse(bIso);
  const aValid = !Number.isNaN(aTime);
  const bValid = !Number.isNaN(bTime);

  if (aValid && bValid && aTime !== bTime) {
    return bTime - aTime;
  }
  if (aValid !== bValid) {
    return bValid ? 1 : -1;
  }
  return bId - aId;
}

function isAppointmentOnOrAfterReference(
  appointment: PatientDashboardAppointment,
  reference: { date: string; time: string }
): boolean {
  const dateCompare = appointment.appointmentDate.localeCompare(reference.date);
  if (dateCompare > 0) return true;
  if (dateCompare < 0) return false;

  const endOrStart =
    normalizeClockTime(appointment.endTime) ??
    normalizeClockTime(appointment.startTime) ??
    appointment.startTime;
  return endOrStart.localeCompare(reference.time) >= 0;
}

/**
 * Selects and sorts upcoming patient appointments chronologically (soonest first).
 * When `options.now` is omitted, filters by active upcoming statuses only so SSR
 * and client output cannot diverge.
 */
export function selectUpcomingAppointments(
  appointments: readonly PatientDashboardAppointment[],
  options: SelectAppointmentsOptions = {}
): PatientDashboardAppointment[] {
  const reference =
    options.now !== undefined
      ? getReferenceDateAndTime(options.now, options.timeZone)
      : null;

  const sorted = appointments
    .filter((appointment) => {
      if (!UPCOMING_PATIENT_APPOINTMENT_STATUSES.has(appointment.status)) {
        return false;
      }
      if (!reference) {
        return true;
      }
      return isAppointmentOnOrAfterReference(appointment, reference);
    })
    .sort(compareAppointmentScheduleAsc);

  return typeof options.limit === "number" && options.limit >= 0
    ? sorted.slice(0, options.limit)
    : sorted;
}

/**
 * Selects and sorts recent/past patient appointments (most recent first).
 */
export function selectRecentAppointments(
  appointments: readonly PatientDashboardAppointment[],
  options: SelectRecentAppointmentsOptions = {}
): PatientDashboardAppointment[] {
  const {
    now,
    timeZone,
    limit = 5,
    includeCancelledOrRejected = true,
  } = options;
  const reference =
    now !== undefined ? getReferenceDateAndTime(now, timeZone) : null;

  const filtered = appointments.filter((appointment) => {
    if (
      !includeCancelledOrRejected &&
      (appointment.status === "CANCELLED" || appointment.status === "REJECTED")
    ) {
      return false;
    }

    if (TERMINAL_PATIENT_APPOINTMENT_STATUSES.has(appointment.status)) {
      return true;
    }

    if (!reference) {
      return false;
    }

    return !isAppointmentOnOrAfterReference(appointment, reference);
  });

  const sorted = filtered.sort((a, b) => compareAppointmentScheduleAsc(b, a));
  return limit >= 0 ? sorted.slice(0, limit) : sorted;
}

/**
 * Returns the most recent medical records sorted newest-first without mutating input.
 */
export function selectRecentMedicalRecords(
  records: readonly PatientDashboardMedicalRecord[],
  limit = 5
): PatientDashboardMedicalRecord[] {
  const sorted = [...records].sort((a, b) =>
    compareTimestampDesc(a.createdAt, b.createdAt, a.id, b.id)
  );
  return limit >= 0 ? sorted.slice(0, limit) : sorted;
}

/**
 * Returns the most recent prescriptions sorted newest-first without mutating input.
 */
export function selectRecentPrescriptions(
  prescriptions: readonly PatientDashboardPrescription[],
  limit = 5
): PatientDashboardPrescription[] {
  const sorted = [...prescriptions].sort((a, b) =>
    compareTimestampDesc(a.createdAt, b.createdAt, a.id, b.id)
  );
  return limit >= 0 ? sorted.slice(0, limit) : sorted;
}

/**
 * Counts unread notifications for the authenticated patient.
 */
export function countUnreadNotifications(
  notifications: readonly PatientNotification[]
): number {
  let count = 0;
  for (const notification of notifications) {
    if (!notification.isRead) {
      count += 1;
    }
  }
  return count;
}

/**
 * Sums unread message counts across patient conversation previews.
 */
export function countUnreadConversationMessages(
  conversations: readonly PatientConversationPreview[]
): number {
  let total = 0;
  for (const conversation of conversations) {
    if (Number.isFinite(conversation.unreadCount) && conversation.unreadCount > 0) {
      total += conversation.unreadCount;
    }
  }
  return total;
}

/**
 * Calculates profile completeness across core patient identity and emergency fields.
 */
export function computePatientProfileCompleteness(
  profile: PatientProfile | null | undefined
): PatientProfileCompleteness {
  const totalCount = PROFILE_COMPLETENESS_FIELDS.length;

  if (!profile) {
    return {
      percentage: 0,
      completedCount: 0,
      totalCount,
      missingFields: [...PROFILE_COMPLETENESS_FIELDS],
      isComplete: false,
    };
  }

  const missingFields: PatientProfileCompletenessField[] = [];
  for (const field of PROFILE_COMPLETENESS_FIELDS) {
    const raw = profile[field];
    if (typeof raw !== "string" || raw.trim().length === 0) {
      missingFields.push(field);
    }
  }

  const completedCount = totalCount - missingFields.length;
  const percentage = Math.round((completedCount / totalCount) * 100);

  return {
    percentage,
    completedCount,
    totalCount,
    missingFields,
    isComplete: missingFields.length === 0,
  };
}

/**
 * Formats a byte count into a human-readable file size label (B, KB, MB, GB).
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  if (unitIndex === 0) {
    return `${Math.round(value)} B`;
  }

  const formatted = value >= 10 ? value.toFixed(1) : value.toFixed(2);
  return `${formatted.replace(/\.0+$/, "").replace(/(\.\d)0$/, "$1")} ${units[unitIndex]}`;
}
