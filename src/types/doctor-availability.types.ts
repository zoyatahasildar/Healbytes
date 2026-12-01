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

export type AvailabilitySlotStatus =
  | "AVAILABLE"
  | "REQUESTED"
  | "BOOKED"
  | "BLOCKED";

export interface DoctorAvailabilitySlot {
  id: string;
  doctorId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // 24-hour HH:mm
  endTime: string; // 24-hour HH:mm
  slotDurationMinutes: number;
  status: AvailabilitySlotStatus;
  createdAt: string;
}

export interface CreateAvailabilitySlotRequest {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm or HH:mm:ss
  endTime: string; // HH:mm or HH:mm:ss
  slotDurationMinutes: number;
}

export interface UpdateAvailabilitySlotRequest {
  date?: string;
  startTime?: string;
  endTime?: string;
  slotDurationMinutes?: number;
  status?: AvailabilitySlotStatus;
}

export interface ListAvailabilitySlotsParams {
  slotDate?: string; // YYYY-MM-DD
}

export interface GenerateSlotsResult {
  createdCount: number;
  skippedCount: number;
  slots: DoctorAvailabilitySlot[];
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

  listSlots?(
    params?: ListAvailabilitySlotsParams,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot[]>>;

  createSlot?(
    payload: CreateAvailabilitySlotRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot>>;

  updateSlot?(
    slotId: string,
    payload: UpdateAvailabilitySlotRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot>>;

  deleteSlot?(
    slotId: string,
    token?: string
  ): Promise<ApiResponse<null>>;

  listDoctorAvailableSlots?(
    doctorId: string,
    params?: ListAvailabilitySlotsParams
  ): Promise<ApiResponse<DoctorAvailabilitySlot[]>>;

  generateSlots?(
    days?: number,
    startDate?: string,
    token?: string
  ): Promise<ApiResponse<GenerateSlotsResult>>;
}
