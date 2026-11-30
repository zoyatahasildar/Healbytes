import {
  computeAppointmentMetrics,
  filterDoctorAppointments,
} from "./doctor-appointments.validators";
import {
  getDayOfWeekFromIsoDate,
  getTodayDateInTimezone,
  parseTimeToMinutes,
  resolveSlotsForDate,
} from "./doctor-availability.validators";
import type {
  AppointmentStatus,
  DoctorAppointment,
  DoctorAvailabilityConfig,
  GeneratedAppointmentSlot,
  TimeInterval,
} from "@/types";

export interface DashboardComputedStats {
  totalAppointments: number;
  pendingRequests: number;
  todayAppointments: number;
  completedAppointments: number;
  /** Derived unique patients seen across current appointments (full patient roster API pending). */
  appointmentPatientsCount: number;
}

export interface AppointmentActivityItem {
  id: string;
  appointmentId: string;
  patientName: string;
  toStatus: AppointmentStatus;
  changedAt: string;
  actor: "patient" | "doctor" | "system";
  note?: string;
}

export interface TodayAvailabilitySummary {
  todayDate: string;
  isAvailableToday: boolean;
  statusLabel:
    | "Available Today"
    | "Consultations Paused"
    | "On Leave Today"
    | "Off Duty Today"
    | "No Remaining Slots";
  workingIntervals: TimeInterval[];
  breaks: TimeInterval[];
  sourceReason?: string;
  nextSlotsDate: string;
  nextSlotsIsToday: boolean;
  nextAvailableSlots: GeneratedAppointmentSlot[];
}

function getCurrentMinutesInTimezone(timezone?: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || undefined,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    const hour = Number(map.hour === "24" ? "0" : map.hour);
    const minute = Number(map.minute);
    if (!Number.isNaN(hour) && !Number.isNaN(minute)) {
      return hour * 60 + minute;
    }
  } catch {
    // Fallback to local clock minutes
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function computeDashboardStats(
  appointments: DoctorAppointment[],
  timezone?: string
): DashboardComputedStats {
  const metrics = computeAppointmentMetrics(appointments);
  const todayDate = getTodayDateInTimezone(timezone);
  const todayList = filterDoctorAppointments(
    appointments,
    { date: todayDate },
    timezone
  );
  const uniquePatients = new Set(appointments.map((a) => a.patientId));

  return {
    totalAppointments: metrics.total,
    pendingRequests: metrics.pending,
    todayAppointments: todayList.length,
    completedAppointments: metrics.completed,
    appointmentPatientsCount: uniquePatients.size,
  };
}

export function buildRecentAppointmentActivity(
  appointments: DoctorAppointment[],
  limit = 6
): AppointmentActivityItem[] {
  const events: AppointmentActivityItem[] = [];

  for (const appt of appointments) {
    for (const entry of appt.statusHistory) {
      events.push({
        id: `${appt.id}_${entry.id}`,
        appointmentId: appt.id,
        patientName: appt.patientName,
        toStatus: entry.toStatus,
        changedAt: entry.changedAt,
        actor: entry.actor,
        note: entry.note,
      });
    }
  }

  return events
    .sort(
      (a, b) =>
        new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime()
    )
    .slice(0, limit);
}

export function buildAvailabilitySummary(
  availability: DoctorAvailabilityConfig | null,
  isDoctorOnline: boolean
): TodayAvailabilitySummary | null {
  if (!availability) return null;

  const todayDate = getTodayDateInTimezone(availability.timezone);
  const todayResolved = resolveSlotsForDate(availability, todayDate);
  const nowMinutes = getCurrentMinutesInTimezone(availability.timezone);

  let workingIntervals: TimeInterval[] = [];
  let breaks: TimeInterval[] = [];

  if (todayResolved.source === "override") {
    const ovr = availability.dateOverrides.find((d) => d.date === todayDate);
    if (ovr) {
      workingIntervals = ovr.workingIntervals;
      breaks = ovr.breaks;
    }
  } else if (todayResolved.source === "weekly") {
    const dayKey = getDayOfWeekFromIsoDate(todayDate);
    const dayCfg = availability.weeklySchedule.find((d) => d.day === dayKey);
    if (dayCfg?.enabled) {
      workingIntervals = dayCfg.workingIntervals;
      breaks = dayCfg.breaks;
    }
  }

  const remainingTodaySlots = todayResolved.slots.filter((slot) => {
    const startMins = parseTimeToMinutes(slot.startTime);
    return startMins !== null && startMins > nowMinutes;
  });

  let nextSlotsDate = todayDate;
  let nextSlotsIsToday = true;
  let nextAvailableSlots = remainingTodaySlots.slice(0, 6);

  if (nextAvailableSlots.length === 0) {
    nextSlotsIsToday = false;
    for (let offset = 1; offset <= 7; offset++) {
      const candidateDate = addDaysToIsoDate(todayDate, offset);
      const resolved = resolveSlotsForDate(availability, candidateDate);
      if (resolved.slots.length > 0) {
        nextSlotsDate = candidateDate;
        nextAvailableSlots = resolved.slots.slice(0, 6);
        break;
      }
    }
  }

  let statusLabel: TodayAvailabilitySummary["statusLabel"] = "Available Today";
  let isAvailableToday = true;

  if (!isDoctorOnline) {
    statusLabel = "Consultations Paused";
    isAvailableToday = false;
  } else if (todayResolved.source === "unavailable") {
    statusLabel = "On Leave Today";
    isAvailableToday = false;
  } else if (
    todayResolved.source === "day_off" ||
    todayResolved.slots.length === 0
  ) {
    statusLabel = "Off Duty Today";
    isAvailableToday = false;
  } else if (remainingTodaySlots.length === 0) {
    statusLabel = "No Remaining Slots";
    isAvailableToday = false;
  }

  return {
    todayDate,
    isAvailableToday,
    statusLabel,
    workingIntervals,
    breaks,
    sourceReason: todayResolved.reason,
    nextSlotsDate,
    nextSlotsIsToday,
    nextAvailableSlots,
  };
}
