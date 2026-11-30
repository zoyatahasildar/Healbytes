import type { ApiResponse } from "./common";

export type DayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type SlotDurationMinutes = 15 | 20 | 30 | 45 | 60;

export interface TimeInterval {
  id: string;
  startTime: string; // 24-hour HH:mm
  endTime: string; // 24-hour HH:mm
}

export interface DayAvailability {
  day: DayOfWeek;
  enabled: boolean;
  workingIntervals: TimeInterval[];
  breaks: TimeInterval[];
}

export interface DateOverride {
  id: string;
  date: string; // YYYY-MM-DD
  reason?: string;
  workingIntervals: TimeInterval[];
  breaks: TimeInterval[];
}

export interface UnavailableDateEntry {
  id: string;
  date: string; // YYYY-MM-DD
  reason?: string;
}

export interface DoctorAvailabilityConfig {
  doctorId: string;
  timezone: string;
  slotDurationMinutes: SlotDurationMinutes;
  weeklySchedule: DayAvailability[];
  dateOverrides: DateOverride[];
  unavailableDates: UnavailableDateEntry[];
  updatedAt: string;
}

export interface UpdateDoctorAvailabilityRequest {
  timezone: string;
  slotDurationMinutes: SlotDurationMinutes;
  weeklySchedule: DayAvailability[];
  dateOverrides: DateOverride[];
  unavailableDates: UnavailableDateEntry[];
}

export interface GeneratedAppointmentSlot {
  startTime: string;
  endTime: string;
}

export interface DoctorAvailabilityAdapter {
  getAvailability(
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  saveAvailability(
    payload: UpdateDoctorAvailabilityRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  updateSlotDuration(
    slotDurationMinutes: SlotDurationMinutes,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  upsertDateOverride(
    override: DateOverride,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  removeDateOverride(
    overrideId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  addUnavailableDate(
    entry: UnavailableDateEntry,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;

  removeUnavailableDate(
    entryId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>>;
}
