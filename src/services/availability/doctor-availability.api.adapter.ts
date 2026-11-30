import { apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  DateOverride,
  DoctorAvailabilityAdapter,
  DoctorAvailabilityConfig,
  SlotDurationMinutes,
  UnavailableDateEntry,
  UpdateDoctorAvailabilityRequest,
} from "@/types";

/**
 * Placeholder endpoint contract awaiting finalization by Member 3 (Backend).
 * Keep all availability endpoint paths isolated here for easy alignment.
 */
const AVAILABILITY_ENDPOINTS = {
  root: "/doctors/me/availability",
  slotDuration: "/doctors/me/availability/slot-duration",
  dateOverrides: "/doctors/me/availability/overrides",
  unavailableDates: "/doctors/me/availability/unavailable-dates",
} as const;

export const apiDoctorAvailabilityAdapter: DoctorAvailabilityAdapter = {
  getAvailability: (token?: string) =>
    apiClient.get<ApiResponse<DoctorAvailabilityConfig>>(
      AVAILABILITY_ENDPOINTS.root,
      { token }
    ),

  saveAvailability: (
    payload: UpdateDoctorAvailabilityRequest,
    token?: string
  ) =>
    apiClient.put<ApiResponse<DoctorAvailabilityConfig>>(
      AVAILABILITY_ENDPOINTS.root,
      payload,
      { token }
    ),

  updateSlotDuration: (
    slotDurationMinutes: SlotDurationMinutes,
    token?: string
  ) =>
    apiClient.patch<ApiResponse<DoctorAvailabilityConfig>>(
      AVAILABILITY_ENDPOINTS.slotDuration,
      { slotDurationMinutes },
      { token }
    ),

  upsertDateOverride: (override: DateOverride, token?: string) =>
    apiClient.put<ApiResponse<DoctorAvailabilityConfig>>(
      `${AVAILABILITY_ENDPOINTS.dateOverrides}/${encodeURIComponent(override.id)}`,
      override,
      { token }
    ),

  removeDateOverride: (overrideId: string, token?: string) =>
    apiClient.delete<ApiResponse<DoctorAvailabilityConfig>>(
      `${AVAILABILITY_ENDPOINTS.dateOverrides}/${encodeURIComponent(overrideId)}`,
      { token }
    ),

  addUnavailableDate: (entry: UnavailableDateEntry, token?: string) =>
    apiClient.post<ApiResponse<DoctorAvailabilityConfig>>(
      AVAILABILITY_ENDPOINTS.unavailableDates,
      entry,
      { token }
    ),

  removeUnavailableDate: (entryId: string, token?: string) =>
    apiClient.delete<ApiResponse<DoctorAvailabilityConfig>>(
      `${AVAILABILITY_ENDPOINTS.unavailableDates}/${encodeURIComponent(entryId)}`,
      { token }
    ),
};
