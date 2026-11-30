import {
  DAYS_OF_WEEK,
  validateDoctorAvailability,
} from "@/lib/doctor-availability.validators";
import { ApiClientError } from "@/services/api/client";
import {
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import type {
  ApiResponse,
  DateOverride,
  DayAvailability,
  DoctorAvailabilityAdapter,
  DoctorAvailabilityConfig,
  SlotDurationMinutes,
  UnavailableDateEntry,
  UpdateDoctorAvailabilityRequest,
} from "@/types";

const MOCK_AVAILABILITY_STORAGE_KEY =
  "healbytes_mock_doctor_availability_v1";

function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function createDefaultWeeklySchedule(): DayAvailability[] {
  return DAYS_OF_WEEK.map(({ key }) => {
    const isWeekday = key !== "saturday" && key !== "sunday";
    return {
      day: key,
      enabled: isWeekday,
      workingIntervals: isWeekday
        ? [{ id: `${key}_shift_1`, startTime: "09:00", endTime: "17:00" }]
        : [],
      breaks: isWeekday
        ? [{ id: `${key}_break_1`, startTime: "13:00", endTime: "14:00" }]
        : [],
    };
  });
}

function createDefaultAvailability(
  doctorId: string
): DoctorAvailabilityConfig {
  return {
    doctorId,
    timezone: detectBrowserTimezone(),
    slotDurationMinutes: 30,
    weeklySchedule: createDefaultWeeklySchedule(),
    dateOverrides: [],
    unavailableDates: [],
    updatedAt: new Date().toISOString(),
  };
}

function readAllMockAvailability(): Record<string, DoctorAvailabilityConfig> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MOCK_AVAILABILITY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DoctorAvailabilityConfig>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllMockAvailability(
  map: Record<string, DoctorAvailabilityConfig>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOCK_AVAILABILITY_STORAGE_KEY,
      JSON.stringify(map)
    );
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

function resolveAuthenticatedMockDoctorId(token?: string): string {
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

function getOrInitDoctorConfig(doctorId: string): {
  all: Record<string, DoctorAvailabilityConfig>;
  current: DoctorAvailabilityConfig;
} {
  const all = readAllMockAvailability();
  const current = all[doctorId] ?? createDefaultAvailability(doctorId);
  return { all, current };
}

function persistAndValidate(
  doctorId: string,
  all: Record<string, DoctorAvailabilityConfig>,
  nextRequest: UpdateDoctorAvailabilityRequest
): DoctorAvailabilityConfig {
  const validation = validateDoctorAvailability(nextRequest);
  if (!validation.isValid) {
    throw new ApiClientError(
      {
        message:
          validation.summaryMessages[0] ||
          "Availability configuration contains validation errors.",
        code: "VALIDATION_ERROR",
        statusCode: 422,
      },
      422
    );
  }

  const saved: DoctorAvailabilityConfig = {
    doctorId,
    timezone: nextRequest.timezone,
    slotDurationMinutes: nextRequest.slotDurationMinutes,
    weeklySchedule: nextRequest.weeklySchedule,
    dateOverrides: [...nextRequest.dateOverrides].sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    unavailableDates: [...nextRequest.unavailableDates].sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    updatedAt: new Date().toISOString(),
  };

  writeAllMockAvailability({
    ...all,
    [doctorId]: saved,
  });

  return saved;
}

/**
 * TEMPORARY MOCK ADAPTER:
 * Persists availability rules per doctor in browser localStorage until
 * Member 3 delivers the live scheduling endpoints.
 */
export const mockDoctorAvailabilityAdapter: DoctorAvailabilityAdapter = {
  async getAvailability(
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(300);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    if (!all[doctorId]) {
      writeAllMockAvailability({ ...all, [doctorId]: current });
    }
    return {
      success: true,
      data: current,
    };
  },

  async saveAvailability(
    payload: UpdateDoctorAvailabilityRequest,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(400);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all } = getOrInitDoctorConfig(doctorId);
    const saved = persistAndValidate(doctorId, all, payload);

    return {
      success: true,
      message: "Availability schedule saved.",
      data: saved,
    };
  },

  async updateSlotDuration(
    slotDurationMinutes: SlotDurationMinutes,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(250);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    const saved = persistAndValidate(doctorId, all, {
      ...current,
      slotDurationMinutes,
    });

    return {
      success: true,
      message: "Slot duration updated.",
      data: saved,
    };
  },

  async upsertDateOverride(
    override: DateOverride,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(250);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    const filtered = current.dateOverrides.filter(
      (item) => item.id !== override.id
    );
    const saved = persistAndValidate(doctorId, all, {
      ...current,
      dateOverrides: [...filtered, override],
    });

    return {
      success: true,
      message: "Date override saved.",
      data: saved,
    };
  },

  async removeDateOverride(
    overrideId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(200);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    const saved = persistAndValidate(doctorId, all, {
      ...current,
      dateOverrides: current.dateOverrides.filter(
        (item) => item.id !== overrideId
      ),
    });

    return {
      success: true,
      message: "Date override removed.",
      data: saved,
    };
  },

  async addUnavailableDate(
    entry: UnavailableDateEntry,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(250);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    const saved = persistAndValidate(doctorId, all, {
      ...current,
      unavailableDates: [...current.unavailableDates, entry],
    });

    return {
      success: true,
      message: "Leave date added.",
      data: saved,
    };
  },

  async removeUnavailableDate(
    entryId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAvailabilityConfig>> {
    await mockDelay(200);
    const doctorId = resolveAuthenticatedMockDoctorId(token);
    const { all, current } = getOrInitDoctorConfig(doctorId);
    const saved = persistAndValidate(doctorId, all, {
      ...current,
      unavailableDates: current.unavailableDates.filter(
        (item) => item.id !== entryId
      ),
    });

    return {
      success: true,
      message: "Leave date removed.",
      data: saved,
    };
  },
};
