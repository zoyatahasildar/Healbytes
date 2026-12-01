import type {
  DateOverride,
  DayAvailability,
  DayOfWeek,
  DoctorAvailabilitySlot,
  GeneratedAppointmentSlot,
  SlotDurationMinutes,
  TimeInterval,
  UnavailableDateEntry,
  UpdateDoctorAvailabilityRequest,
} from "@/types";

export const DAYS_OF_WEEK: { key: DayOfWeek; label: string }[] = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

export const ALLOWED_SLOT_DURATIONS: SlotDurationMinutes[] = [
  15, 20, 30, 45, 60,
];

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function parseTimeToMinutes(time: string): number | null {
  const match = TIME_24H_REGEX.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr.trim())) return false;
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Returns today's YYYY-MM-DD string in the doctor's configured IANA timezone.
 */
export function getTodayDateInTimezone(timezone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const formatted = formatter.format(new Date());
    if (ISO_DATE_REGEX.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback to local calendar date if timezone string is unsupported.
  }

  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Maps a YYYY-MM-DD date string to its DayOfWeek using UTC calendar math
 * so local system offsets never shift the calendar day.
 */
export function getDayOfWeekFromIsoDate(dateStr: string): DayOfWeek | null {
  if (!isValidIsoDate(dateStr)) return null;
  const [year, month, day] = dateStr.split("-").map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const map: DayOfWeek[] = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  return map[utcDay];
}

export interface IntervalScheduleErrors {
  dayError?: string;
  intervalErrors: Record<string, string>;
  breakErrors: Record<string, string>;
}

/**
 * Validates working intervals and break intervals for a single day or date override.
 */
export function validateIntervalsAndBreaks(
  workingIntervals: TimeInterval[],
  breaks: TimeInterval[]
): IntervalScheduleErrors {
  const result: IntervalScheduleErrors = {
    intervalErrors: {},
    breakErrors: {},
  };

  if (workingIntervals.length === 0) {
    result.dayError = "Add at least one working time interval.";
    return result;
  }

  const parsedWorking: { id: string; start: number; end: number }[] = [];

  for (const interval of workingIntervals) {
    const start = parseTimeToMinutes(interval.startTime);
    const end = parseTimeToMinutes(interval.endTime);

    if (start === null || end === null) {
      result.intervalErrors[interval.id] =
        "Enter valid start and end times (HH:mm).";
      continue;
    }

    if (start >= end) {
      result.intervalErrors[interval.id] =
        "End time must be later than start time.";
      continue;
    }

    parsedWorking.push({ id: interval.id, start, end });
  }

  const sortedWorking = [...parsedWorking].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sortedWorking.length; i++) {
    const prev = sortedWorking[i - 1];
    const curr = sortedWorking[i];
    if (curr.start < prev.end) {
      result.intervalErrors[curr.id] =
        "Working intervals cannot overlap with another shift.";
      if (!result.intervalErrors[prev.id]) {
        result.intervalErrors[prev.id] =
          "Working intervals cannot overlap with another shift.";
      }
    }
  }

  const parsedBreaks: { id: string; start: number; end: number }[] = [];

  for (const brk of breaks) {
    const start = parseTimeToMinutes(brk.startTime);
    const end = parseTimeToMinutes(brk.endTime);

    if (start === null || end === null) {
      result.breakErrors[brk.id] =
        "Enter valid break start and end times (HH:mm).";
      continue;
    }

    if (start >= end) {
      result.breakErrors[brk.id] =
        "Break end time must be later than start time.";
      continue;
    }

    const fitsInWorkingInterval = parsedWorking.some(
      (work) => start >= work.start && end <= work.end
    );

    if (!fitsInWorkingInterval) {
      result.breakErrors[brk.id] =
        "Break interval must fall completely within an active working interval.";
      continue;
    }

    parsedBreaks.push({ id: brk.id, start, end });
  }

  const sortedBreaks = [...parsedBreaks].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sortedBreaks.length; i++) {
    const prev = sortedBreaks[i - 1];
    const curr = sortedBreaks[i];
    if (curr.start < prev.end) {
      result.breakErrors[curr.id] =
        "Break intervals cannot overlap with another break.";
      if (!result.breakErrors[prev.id]) {
        result.breakErrors[prev.id] =
          "Break intervals cannot overlap with another break.";
      }
    }
  }

  return result;
}

export function validateSlotDuration(
  duration: number
): string | undefined {
  if (!ALLOWED_SLOT_DURATIONS.includes(duration as SlotDurationMinutes)) {
    return "Slot duration must be 15, 20, 30, 45, or 60 minutes.";
  }
  return undefined;
}

export interface DateOverrideValidationResult {
  dateError?: string;
  scheduleErrors: IntervalScheduleErrors;
}

export function validateDateOverrideInput(
  override: DateOverride,
  existingOverrides: DateOverride[],
  unavailableDates: UnavailableDateEntry[],
  timezone?: string
): DateOverrideValidationResult {
  const trimmedDate = override.date.trim();
  const today = getTodayDateInTimezone(timezone);
  let dateError: string | undefined;

  if (!trimmedDate) {
    dateError = "Select a date for this override.";
  } else if (!isValidIsoDate(trimmedDate)) {
    dateError = "Enter a valid calendar date (YYYY-MM-DD).";
  } else if (trimmedDate < today) {
    dateError = "Past dates cannot be configured as schedule overrides.";
  } else if (
    existingOverrides.some(
      (item) => item.id !== override.id && item.date === trimmedDate
    )
  ) {
    dateError = "A schedule override already exists for this date.";
  } else if (unavailableDates.some((item) => item.date === trimmedDate)) {
    dateError =
      "This date is marked as unavailable/leave. Remove the leave entry first.";
  }

  const scheduleErrors = validateIntervalsAndBreaks(
    override.workingIntervals,
    override.breaks
  );

  return { dateError, scheduleErrors };
}

export function validateUnavailableDateInput(
  date: string,
  existingUnavailable: UnavailableDateEntry[],
  existingOverrides: DateOverride[],
  timezone?: string
): string | undefined {
  const trimmed = date.trim();
  const today = getTodayDateInTimezone(timezone);

  if (!trimmed) {
    return "Select an unavailable/leave date.";
  }
  if (!isValidIsoDate(trimmed)) {
    return "Enter a valid calendar date (YYYY-MM-DD).";
  }
  if (trimmed < today) {
    return "Past dates cannot be added as leave dates.";
  }
  if (existingUnavailable.some((item) => item.date === trimmed)) {
    return "This date is already listed as unavailable.";
  }
  if (existingOverrides.some((item) => item.date === trimmed)) {
    return "This date has a custom schedule override. Remove the override first.";
  }
  return undefined;
}

export interface AvailabilityValidationSummary {
  isValid: boolean;
  slotDurationError?: string;
  timezoneError?: string;
  dayErrors: Partial<Record<DayOfWeek, IntervalScheduleErrors>>;
  overrideErrors: Record<string, DateOverrideValidationResult>;
  unavailableErrors: Record<string, string>;
  summaryMessages: string[];
}

export function validateDoctorAvailability(
  config: UpdateDoctorAvailabilityRequest
): AvailabilityValidationSummary {
  const summaryMessages: string[] = [];
  const slotDurationError = validateSlotDuration(config.slotDurationMinutes);
  if (slotDurationError) {
    summaryMessages.push(slotDurationError);
  }

  let timezoneError: string | undefined;
  if (!config.timezone.trim()) {
    timezoneError = "Timezone is required.";
    summaryMessages.push(timezoneError);
  }

  const dayErrors: Partial<Record<DayOfWeek, IntervalScheduleErrors>> = {};
  for (const dayItem of config.weeklySchedule) {
    if (!dayItem.enabled) continue;
    const errors = validateIntervalsAndBreaks(
      dayItem.workingIntervals,
      dayItem.breaks
    );
    const hasErrors =
      Boolean(errors.dayError) ||
      Object.keys(errors.intervalErrors).length > 0 ||
      Object.keys(errors.breakErrors).length > 0;

    if (hasErrors) {
      dayErrors[dayItem.day] = errors;
      const dayLabel =
        DAYS_OF_WEEK.find((d) => d.key === dayItem.day)?.label ?? dayItem.day;
      summaryMessages.push(`${dayLabel} schedule contains invalid times or breaks.`);
    }
  }

  const overrideErrors: Record<string, DateOverrideValidationResult> = {};
  for (const override of config.dateOverrides) {
    const check = validateDateOverrideInput(
      override,
      config.dateOverrides,
      config.unavailableDates,
      config.timezone
    );
    const hasErrors =
      Boolean(check.dateError) ||
      Boolean(check.scheduleErrors.dayError) ||
      Object.keys(check.scheduleErrors.intervalErrors).length > 0 ||
      Object.keys(check.scheduleErrors.breakErrors).length > 0;

    if (hasErrors) {
      overrideErrors[override.id] = check;
      summaryMessages.push(
        `Date override (${override.date || "unset"}) has validation errors.`
      );
    }
  }

  const unavailableErrors: Record<string, string> = {};
  for (const entry of config.unavailableDates) {
    const others = config.unavailableDates.filter(
      (item) => item.id !== entry.id
    );
    const err = validateUnavailableDateInput(
      entry.date,
      others,
      config.dateOverrides,
      config.timezone
    );
    if (err) {
      unavailableErrors[entry.id] = err;
      summaryMessages.push(`Unavailable date (${entry.date}): ${err}`);
    }
  }

  const isValid =
    !slotDurationError &&
    !timezoneError &&
    Object.keys(dayErrors).length === 0 &&
    Object.keys(overrideErrors).length === 0 &&
    Object.keys(unavailableErrors).length === 0;

  return {
    isValid,
    slotDurationError,
    timezoneError,
    dayErrors,
    overrideErrors,
    unavailableErrors,
    summaryMessages,
  };
}

/**
 * Generates non-overlapping appointment slots for a given working/break schedule.
 * Returns an empty array if the schedule has invalid intervals or overlaps.
 */
export function generateAppointmentSlots(
  workingIntervals: TimeInterval[],
  breaks: TimeInterval[],
  slotDurationMinutes: SlotDurationMinutes
): GeneratedAppointmentSlot[] {
  if (validateSlotDuration(slotDurationMinutes)) return [];
  const check = validateIntervalsAndBreaks(workingIntervals, breaks);
  if (
    check.dayError ||
    Object.keys(check.intervalErrors).length > 0 ||
    Object.keys(check.breakErrors).length > 0
  ) {
    return [];
  }

  const parsedBreaks = breaks
    .map((b) => ({
      start: parseTimeToMinutes(b.startTime)!,
      end: parseTimeToMinutes(b.endTime)!,
    }))
    .sort((a, b) => a.start - b.start);

  const sortedWorking = workingIntervals
    .map((w) => ({
      start: parseTimeToMinutes(w.startTime)!,
      end: parseTimeToMinutes(w.endTime)!,
    }))
    .sort((a, b) => a.start - b.start);

  const slots: GeneratedAppointmentSlot[] = [];

  for (const work of sortedWorking) {
    let cursor = work.start;
    while (cursor + slotDurationMinutes <= work.end) {
      const slotEnd = cursor + slotDurationMinutes;
      const overlappingBreak = parsedBreaks.find(
        (brk) => cursor < brk.end && slotEnd > brk.start
      );

      if (overlappingBreak) {
        cursor = overlappingBreak.end;
        continue;
      }

      slots.push({
        startTime: formatMinutesToTime(cursor),
        endTime: formatMinutesToTime(slotEnd),
      });
      cursor = slotEnd;
    }
  }

  return slots;
}

export function resolveSlotsForDate(
  config: Pick<
    UpdateDoctorAvailabilityRequest,
    "weeklySchedule" | "dateOverrides" | "unavailableDates" | "slotDurationMinutes"
  >,
  dateStr: string
): {
  source: "unavailable" | "override" | "weekly" | "day_off" | "invalid_date";
  reason?: string;
  slots: GeneratedAppointmentSlot[];
} {
  if (!isValidIsoDate(dateStr)) {
    return { source: "invalid_date", slots: [] };
  }

  const leave = config.unavailableDates.find((item) => item.date === dateStr);
  if (leave) {
    return { source: "unavailable", reason: leave.reason, slots: [] };
  }

  const override = config.dateOverrides.find((item) => item.date === dateStr);
  if (override) {
    return {
      source: "override",
      reason: override.reason,
      slots: generateAppointmentSlots(
        override.workingIntervals,
        override.breaks,
        config.slotDurationMinutes
      ),
    };
  }

  const dayKey = getDayOfWeekFromIsoDate(dateStr);
  const dayConfig: DayAvailability | undefined = config.weeklySchedule.find(
    (d) => d.day === dayKey
  );

  if (!dayConfig || !dayConfig.enabled) {
    return { source: "day_off", slots: [] };
  }

  return {
    source: "weekly",
    slots: generateAppointmentSlots(
      dayConfig.workingIntervals,
      dayConfig.breaks,
      config.slotDurationMinutes
    ),
  };
}

const TIME_WITH_OPTIONAL_SECONDS_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * Converts "HH:mm" or "HH:mm:ss" into backend "HH:MM:SS" without Date/timezone conversion.
 */
export function toBackendTimeString(timeStr: string): string {
  const match = TIME_WITH_OPTIONAL_SECONDS_REGEX.exec(timeStr.trim());
  if (!match) return timeStr.trim();
  const [, hours, minutes, seconds] = match;
  return `${hours}:${minutes}:${seconds ?? "00"}`;
}

/**
 * Normalizes backend "HH:MM:SS" into "HH:mm" without Date/timezone conversion.
 */
export function fromBackendTimeString(timeStr: string): string {
  const match = TIME_WITH_OPTIONAL_SECONDS_REGEX.exec(timeStr.trim());
  if (!match) return timeStr.trim().slice(0, 5);
  return `${match[1]}:${match[2]}`;
}

export interface AvailabilitySlotFormValues {
  date: string;
  startTime: string;
  endTime: string;
  slotDurationMinutes: string;
}

export type AvailabilitySlotField = keyof AvailabilitySlotFormValues;

export function validateAvailabilitySlotForm(
  values: AvailabilitySlotFormValues,
  existingSlots: DoctorAvailabilitySlot[] = [],
  excludeSlotId?: string
): Record<string, string> {
  const errors: Record<string, string> = {};
  const trimmedDate = values.date.trim();
  const today = getTodayDateInTimezone();

  if (!trimmedDate) {
    errors.date = "Select a date for this slot.";
  } else if (!isValidIsoDate(trimmedDate)) {
    errors.date = "Enter a valid calendar date (YYYY-MM-DD).";
  } else if (trimmedDate < today) {
    errors.date = "Cannot schedule availability slots in the past.";
  }

  const startMinutes = parseTimeToMinutes(values.startTime);
  const endMinutes = parseTimeToMinutes(values.endTime);

  if (startMinutes === null) {
    errors.startTime = "Enter a valid start time (HH:mm).";
  }
  if (endMinutes === null) {
    errors.endTime = "Enter a valid end time (HH:mm).";
  }

  if (startMinutes !== null && endMinutes !== null) {
    if (endMinutes <= startMinutes) {
      errors.endTime = "End time must be after start time.";
    } else if (trimmedDate === today) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (startMinutes <= currentMinutes) {
        errors.startTime = "Start time for today must be in the future.";
      }
    }
  }

  const duration = Number(values.slotDurationMinutes);
  if (
    values.slotDurationMinutes.trim() === "" ||
    Number.isNaN(duration) ||
    !Number.isInteger(duration) ||
    duration < 10 ||
    duration > 240
  ) {
    errors.slotDurationMinutes =
      "Slot duration must be a whole number between 10 and 240 minutes.";
  }

  if (
    !errors.date &&
    startMinutes !== null &&
    endMinutes !== null &&
    endMinutes > startMinutes
  ) {
    const overlapping = existingSlots.find((slot) => {
      if (excludeSlotId && slot.id === excludeSlotId) return false;
      if (slot.date !== trimmedDate) return false;
      const existingStart = parseTimeToMinutes(slot.startTime);
      const existingEnd = parseTimeToMinutes(slot.endTime);
      if (existingStart === null || existingEnd === null) return false;
      return startMinutes < existingEnd && endMinutes > existingStart;
    });

    if (overlapping) {
      errors.endTime = `Overlaps with existing slot (${overlapping.startTime}–${overlapping.endTime}) on ${trimmedDate}.`;
    }
  }

  return errors;
}
