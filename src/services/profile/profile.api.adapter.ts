import { apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  DoctorProfile,
  UpdateDoctorProfileRequest,
} from "@/types";
import type { DoctorProfileAdapter } from "./profile.adapter";

/**
 * Placeholder route map awaiting final backend contract from Member 3.
 */
const PROFILE_ENDPOINTS = {
  profile: "/doctors/me",
  availabilityStatus: "/doctors/me/availability-status",
} as const;

export const apiDoctorProfileAdapter: DoctorProfileAdapter = {
  getProfile: (token?: string) =>
    apiClient.get<ApiResponse<DoctorProfile>>(PROFILE_ENDPOINTS.profile, {
      token,
    }),

  updateProfile: (payload: UpdateDoctorProfileRequest, token?: string) =>
    apiClient.patch<ApiResponse<DoctorProfile>>(
      PROFILE_ENDPOINTS.profile,
      payload,
      { token }
    ),

  setAvailability: (isAvailable: boolean, token?: string) =>
    apiClient.patch<ApiResponse<DoctorProfile>>(
      PROFILE_ENDPOINTS.availabilityStatus,
      { isAvailable },
      { token }
    ),
};
