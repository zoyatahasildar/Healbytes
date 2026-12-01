import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import type {
  ApiResponse,
  DoctorProfile,
  UpdateDoctorProfileRequest,
} from "@/types";
import type { DoctorProfileAdapter } from "./profile.adapter";
import {
  mapBackendDoctorProfile,
  type BackendDoctorProfileResponse,
} from "./profile.mapper";

const PROFILE_ENDPOINTS = {
  myProfile: "/doctors/me/profile",
} as const;

export const apiDoctorProfileAdapter: DoctorProfileAdapter = {
  async getProfile(token?: string): Promise<ApiResponse<DoctorProfile>> {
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

    const profile = await apiClient.get<BackendDoctorProfileResponse>(
      PROFILE_ENDPOINTS.myProfile,
      { token: activeToken }
    );

    return {
      success: true,
      data: mapBackendDoctorProfile(profile),
    };
  },

  async updateProfile(
    payload: UpdateDoctorProfileRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>> {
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

    const updated = await apiClient.put<BackendDoctorProfileResponse>(
      PROFILE_ENDPOINTS.myProfile,
      {
        full_name: payload.fullName.trim(),
        phone: payload.phoneNumber.trim(),
        specialization: payload.specialization.trim(),
        qualification: payload.qualifications.trim(),
        experience_years: payload.yearsOfExperience,
        consultation_fee: payload.consultationFee,
        bio: payload.bio.trim(),
      },
      { token: activeToken }
    );

    return {
      success: true,
      message: "Doctor profile updated successfully.",
      data: mapBackendDoctorProfile(updated),
    };
  },

  async setAvailability(): Promise<ApiResponse<DoctorProfile>> {
    throw new ApiClientError(
      {
        message:
          "Profile availability toggle is not supported by the backend API. Manage bookable time slots in the Availability module.",
        code: "UNSUPPORTED_FEATURE",
        statusCode: 501,
      },
      501
    );
  },
};
