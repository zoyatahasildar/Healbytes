import {
  DAYS_OF_WEEK,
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
  DoctorAvailabilityAdapter,
  DoctorAvailabilityConfig,
  DoctorAvailabilitySlot,
  ListAvailabilitySlotsParams,
  SlotDurationMinutes,
  UpdateAvailabilitySlotRequest,
} from "@/types";

const AVAILABILITY_ENDPOINTS = {
  mySlots: "/doctors/me/availability",
  mySlotById: (slotId: string) =>
    `/doctors/me/availability/${encodeURIComponent(slotId)}`,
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

function unsupportedAvailabilityOperation(featureLabel: string): never {
  throw new ApiClientError(
    {
      message: `${featureLabel} is not supported by the backend API. Manage individual date/time slots instead.`,
      code: "UNSUPPORTED_FEATURE",
      statusCode: 501,
    },
    501
  );
}

function toSlotDurationOption(minutes?: number): SlotDurationMinutes {
  const allowed: SlotDurationMinutes[] = [15, 20, 30, 45, 60];
  if (minutes && allowed.includes(minutes as SlotDurationMinutes)) {
    return minutes as SlotDurationMinutes;
  }
  return 30;
}

function projectSlotsToLegacyConfig(
  slots: DoctorAvailabilitySlot[]
): DoctorAvailabilityConfig {
  const slotsByDate = new Map<string, DoctorAvailabilitySlot[]>();
  for (const slot of slots) {
    if (slot.status !== "AVAILABLE") continue;
    const list = slotsByDate.get(slot.date) ?? [];
    list.push(slot);
    slotsByDate.set(slot.date, list);
  }

  const dateOverrides: DateOverride[] = Array.from(slotsByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dateSlots]) => ({
      id: `backend_${date}`,
      date,
      reason: "Scheduled slot",
      workingIntervals: dateSlots.map((s) => ({
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
      })),
      breaks: [],
    }));

  let timezone = "UTC";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    timezone = "UTC";
  }

  return {
    doctorId: slots[0]?.doctorId ?? "",
    timezone,
    slotDurationMinutes: toSlotDurationOption(slots[0]?.slotDurationMinutes),
    weeklySchedule: DAYS_OF_WEEK.map(({ key }) => ({
      day: key,
      enabled: false,
      workingIntervals: [],
      breaks: [],
    })),
    dateOverrides,
    unavailableDates: [],
    updatedAt: slots[0]?.createdAt ?? new Date().toISOString(),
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
    const listRes = await this.listSlots!(undefined, token);
    return {
      success: true,
      data: projectSlotsToLegacyConfig(listRes.data),
    };
  },

  async saveAvailability(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Bulk weekly schedule persistence");
  },

  async updateSlotDuration(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Global slot duration configuration");
  },

  async upsertDateOverride(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Date-specific override configuration");
  },

  async removeDateOverride(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Date-specific override removal");
  },

  async addUnavailableDate(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Unavailable/leave date configuration");
  },

  async removeUnavailableDate(): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    unsupportedAvailabilityOperation("Unavailable/leave date removal");
  },
};
