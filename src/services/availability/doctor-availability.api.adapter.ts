import {
  fromBackendTimeString,
  toBackendTimeString,
} from "@/lib/doctor-availability.validators";
import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import type {
  ApiResponse,
  AvailabilitySlotStatus,
  CreateAvailabilitySlotRequest,
  DateOverride,
  DayAvailability,
  DayOfWeek,
  DoctorAvailabilityAdapter,
  DoctorAvailabilityConfig,
  DoctorAvailabilitySlot,
  GenerateSlotsResult,
  ListAvailabilitySlotsParams,
  SlotDurationMinutes,
  TimeInterval,
  UnavailableDateEntry,
  UpdateAvailabilitySlotRequest,
  UpdateDoctorAvailabilityRequest,
} from "@/types";

const AVAILABILITY_ENDPOINTS = {
  mySlots: "/doctors/me/availability",
  mySlotById: (slotId: string) =>
    `/doctors/me/availability/${encodeURIComponent(slotId)}`,
  myConfig: "/doctors/me/availability/config",
  generateSlots: "/doctors/me/availability/generate-slots",
  doctorAvailableSlots: (doctorId: string) =>
    `/doctors/${encodeURIComponent(doctorId)}/available-slots`,
} as const;

interface BackendAvailabilitySlotResponse {
  id: number;
  doctor_id: number;
  date: string;
  start_time: string;
  end_time: string;
  slot_duration: number;
  status: AvailabilitySlotStatus;
  created_at: string;
}

interface BackendTimeInterval {
  id: string;
  start_time: string;
  end_time: string;
}

interface BackendDayAvailability {
  day: DayOfWeek;
  enabled: boolean;
  working_intervals: BackendTimeInterval[];
  breaks: BackendTimeInterval[];
}

interface BackendDateOverride {
  id: string;
  date: string;
  reason?: string | null;
  working_intervals: BackendTimeInterval[];
  breaks: BackendTimeInterval[];
}

interface BackendUnavailableDate {
  id: string;
  date: string;
  reason?: string | null;
}

interface BackendAvailabilityConfigResponse {
  doctor_id: number;
  timezone: string;
  slot_duration_minutes: number;
  weekly_schedule: BackendDayAvailability[];
  date_overrides: BackendDateOverride[];
  unavailable_dates: BackendUnavailableDate[];
  updated_at: string;
}

interface BackendGenerateSlotsResponse {
  created_count: number;
  skipped_count: number;
  slots: BackendAvailabilitySlotResponse[];
}

interface BackendMessageResponse {
  success: boolean;
  message: string;
  data?: null;
}

function requireToken(token?: string): string {
  const activeToken = token ?? getConfiguredAccessToken() ?? undefined;
  if (!activeToken) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return activeToken;
}

function toSlotDurationOption(minutes?: number): SlotDurationMinutes {
  const allowed: SlotDurationMinutes[] = [15, 20, 30, 45, 60];
  if (minutes && allowed.includes(minutes as SlotDurationMinutes)) {
    return minutes as SlotDurationMinutes;
  }
  return 30;
}

function mapIntervalFromBackend(item: BackendTimeInterval): TimeInterval {
  return {
    id: item.id,
    startTime: fromBackendTimeString(item.start_time),
    endTime: fromBackendTimeString(item.end_time),
  };
}

function mapIntervalToBackend(item: TimeInterval): BackendTimeInterval {
  return {
    id: item.id,
    start_time: item.startTime.slice(0, 5),
    end_time: item.endTime.slice(0, 5),
  };
}

function mapConfigFromBackend(
  raw: BackendAvailabilityConfigResponse
): DoctorAvailabilityConfig {
  return {
    doctorId: String(raw.doctor_id),
    timezone: raw.timezone || "UTC",
    slotDurationMinutes: toSlotDurationOption(raw.slot_duration_minutes),
    weeklySchedule: (raw.weekly_schedule ?? []).map(
      (day): DayAvailability => ({
        day: day.day,
        enabled: day.enabled,
        workingIntervals: (day.working_intervals ?? []).map(mapIntervalFromBackend),
        breaks: (day.breaks ?? []).map(mapIntervalFromBackend),
      })
    ),
    dateOverrides: (raw.date_overrides ?? []).map(
      (ovr): DateOverride => ({
        id: ovr.id,
        date: ovr.date,
        reason: ovr.reason ?? undefined,
        workingIntervals: (ovr.working_intervals ?? []).map(mapIntervalFromBackend),
        breaks: (ovr.breaks ?? []).map(mapIntervalFromBackend),
      })
    ),
    unavailableDates: (raw.unavailable_dates ?? []).map(
      (item): UnavailableDateEntry => ({
        id: item.id,
        date: item.date,
        reason: item.reason ?? undefined,
      })
    ),
    updatedAt: raw.updated_at,
  };
}

function mapConfigToBackend(payload: UpdateDoctorAvailabilityRequest) {
  return {
    timezone: payload.timezone,
    slot_duration_minutes: payload.slotDurationMinutes,
    weekly_schedule: payload.weeklySchedule.map((day) => ({
      day: day.day,
      enabled: day.enabled,
      working_intervals: day.workingIntervals.map(mapIntervalToBackend),
      breaks: day.breaks.map(mapIntervalToBackend),
    })),
    date_overrides: payload.dateOverrides.map((ovr) => ({
      id: ovr.id,
      date: ovr.date,
      reason: ovr.reason ?? null,
      working_intervals: ovr.workingIntervals.map(mapIntervalToBackend),
      breaks: ovr.breaks.map(mapIntervalToBackend),
    })),
    unavailable_dates: payload.unavailableDates.map((item) => ({
      id: item.id,
      date: item.date,
      reason: item.reason ?? null,
    })),
  };
}

function mapBackendAvailabilitySlot(
  slot: BackendAvailabilitySlotResponse
): DoctorAvailabilitySlot {
  return {
    id: String(slot.id),
    doctorId: String(slot.doctor_id),
    date: slot.date,
    startTime: fromBackendTimeString(slot.start_time),
    endTime: fromBackendTimeString(slot.end_time),
    slotDurationMinutes: Number(slot.slot_duration),
    status: slot.status,
    createdAt: slot.created_at,
  };
}

export const apiDoctorAvailabilityAdapter: DoctorAvailabilityAdapter = {
  async listSlots(
    params?: ListAvailabilitySlotsParams,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot[]>> {
    const activeToken = requireToken(token);
    const slots = await apiClient.get<BackendAvailabilitySlotResponse[]>(
      AVAILABILITY_ENDPOINTS.mySlots,
      {
        params: params?.slotDate ? { slot_date: params.slotDate } : undefined,
        token: activeToken,
      }
    );

    return {
      success: true,
      data: slots.map(mapBackendAvailabilitySlot),
    };
  },

  async createSlot(
    payload: CreateAvailabilitySlotRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot>> {
    const activeToken = requireToken(token);
    const created = await apiClient.post<BackendAvailabilitySlotResponse>(
      AVAILABILITY_ENDPOINTS.mySlots,
      {
        date: payload.date.trim(),
        start_time: toBackendTimeString(payload.startTime),
        end_time: toBackendTimeString(payload.endTime),
        slot_duration: payload.slotDurationMinutes,
      },
      { token: activeToken }
    );

    return {
      success: true,
      message: "Availability slot created.",
      data: mapBackendAvailabilitySlot(created),
    };
  },

  async updateSlot(
    slotId: string,
    payload: UpdateAvailabilitySlotRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilitySlot>> {
    const activeToken = requireToken(token);
    const body: Record<string, unknown> = {};
    if (payload.date !== undefined) body.date = payload.date.trim();
    if (payload.startTime !== undefined) {
      body.start_time = toBackendTimeString(payload.startTime);
    }
    if (payload.endTime !== undefined) {
      body.end_time = toBackendTimeString(payload.endTime);
    }
    if (payload.slotDurationMinutes !== undefined) {
      body.slot_duration = payload.slotDurationMinutes;
    }
    if (payload.status !== undefined) {
      body.status = payload.status;
    }

    const updated = await apiClient.put<BackendAvailabilitySlotResponse>(
      AVAILABILITY_ENDPOINTS.mySlotById(slotId),
      body,
      { token: activeToken }
    );

    return {
      success: true,
      message: "Availability slot updated.",
      data: mapBackendAvailabilitySlot(updated),
    };
  },

  async deleteSlot(
    slotId: string,
    token?: string
  ): Promise<ApiResponse<null>> {
    const activeToken = requireToken(token);
    const res = await apiClient.delete<BackendMessageResponse>(
      AVAILABILITY_ENDPOINTS.mySlotById(slotId),
      { token: activeToken }
    );

    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Availability slot deleted.",
      data: null,
    };
  },

  async listDoctorAvailableSlots(
    doctorId: string,
    params?: ListAvailabilitySlotsParams
  ): Promise<ApiResponse<DoctorAvailabilitySlot[]>> {
    const slots = await apiClient.get<BackendAvailabilitySlotResponse[]>(
      AVAILABILITY_ENDPOINTS.doctorAvailableSlots(doctorId),
      {
        params: params?.slotDate ? { slot_date: params.slotDate } : undefined,
      }
    );

    return {
      success: true,
      data: slots.map(mapBackendAvailabilitySlot),
    };
  },

  async getAvailability(
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendAvailabilityConfigResponse>(
      AVAILABILITY_ENDPOINTS.myConfig,
      { token: activeToken }
    );
    return {
      success: true,
      data: mapConfigFromBackend(raw),
    };
  },

  async saveAvailability(
    payload: UpdateDoctorAvailabilityRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.put<BackendAvailabilityConfigResponse>(
      AVAILABILITY_ENDPOINTS.myConfig,
      mapConfigToBackend(payload),
      { token: activeToken }
    );
    return {
      success: true,
      message: "Availability schedule saved.",
      data: mapConfigFromBackend(raw),
    };
  },

  async updateSlotDuration(
    slotDurationMinutes: SlotDurationMinutes,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const current = await this.getAvailability(token);
    return this.saveAvailability(
      {
        timezone: current.data.timezone,
        slotDurationMinutes,
        weeklySchedule: current.data.weeklySchedule,
        dateOverrides: current.data.dateOverrides,
        unavailableDates: current.data.unavailableDates,
      },
      token
    );
  },

  async upsertDateOverride(
    override: DateOverride,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const current = await this.getAvailability(token);
    const filtered = current.data.dateOverrides.filter(
      (item) => item.id !== override.id && item.date !== override.date
    );
    return this.saveAvailability(
      {
        ...current.data,
        dateOverrides: [...filtered, override].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      },
      token
    );
  },

  async removeDateOverride(
    overrideId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const current = await this.getAvailability(token);
    return this.saveAvailability(
      {
        ...current.data,
        dateOverrides: current.data.dateOverrides.filter(
          (item) => item.id !== overrideId
        ),
      },
      token
    );
  },

  async addUnavailableDate(
    entry: UnavailableDateEntry,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const current = await this.getAvailability(token);
    const exists = current.data.unavailableDates.some(
      (item) => item.date === entry.date
    );
    const next = exists
      ? current.data.unavailableDates.map((item) =>
          item.date === entry.date ? entry : item
        )
      : [...current.data.unavailableDates, entry];

    return this.saveAvailability(
      {
        ...current.data,
        unavailableDates: next.sort((a, b) => a.date.localeCompare(b.date)),
      },
      token
    );
  },

  async removeUnavailableDate(
    entryId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    const current = await this.getAvailability(token);
    return this.saveAvailability(
      {
        ...current.data,
        unavailableDates: current.data.unavailableDates.filter(
          (item) => item.id !== entryId
        ),
      },
      token
    );
  },

  async generateSlots(
    days = 14,
    startDate?: string,
    token?: string
  ): Promise<ApiResponse<GenerateSlotsResult>> {
    const activeToken = requireToken(token);
    const res = await apiClient.post<BackendGenerateSlotsResponse>(
      AVAILABILITY_ENDPOINTS.generateSlots,
      {
        days,
        start_date: startDate || undefined,
      },
      { token: activeToken }
    );
    return {
      success: true,
      message: `Generated ${res.created_count} bookable slot(s).`,
      data: {
        createdCount: res.created_count,
        skippedCount: res.skipped_count,
        slots: res.slots.map(mapBackendAvailabilitySlot),
      },
    };
  },
};
