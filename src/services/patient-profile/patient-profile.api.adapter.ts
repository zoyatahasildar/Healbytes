import { apiClient } from "@/services/api/client";
import { executeWithAuthRetry } from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  PatientProfile,
  PatientProfileUpdateRequest,
} from "@/types";
import type {
  PatientProfileAdapter,
  PatientProfileRequestOptions,
  PatientProfileUpdateOptions,
} from "./patient-profile.adapter";
import {
  assertValidPatientProfile,
  buildBackendPatientProfileUpdatePayload,
  mapPatientProfile,
} from "./patient-profile.mapper";

/**
 * Verified FastAPI endpoints from `origin/backend`.
 */
export const PATIENT_PROFILE_ENDPOINTS = {
  profile: "/patients/me/profile",
} as const;

export const apiPatientProfileAdapter: PatientProfileAdapter = {
  async getProfile(
    options?: PatientProfileRequestOptions
  ): Promise<ApiResponse<PatientProfile>> {
    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.get<unknown>(
        PATIENT_PROFILE_ENDPOINTS.profile,
        {
          token: activeToken,
          signal,
        }
      );
      return mapPatientProfile(assertValidPatientProfile(raw));
    }, options);

    return {
      success: true,
      data,
    };
  },

  async updateProfile(
    payload: PatientProfileUpdateRequest,
    options?: PatientProfileUpdateOptions
  ): Promise<ApiResponse<PatientProfile>> {
    const wirePayload = buildBackendPatientProfileUpdatePayload(
      payload,
      options?.baselineProfile
    );

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.put<unknown>(
        PATIENT_PROFILE_ENDPOINTS.profile,
        wirePayload,
        {
          token: activeToken,
          signal,
        }
      );
      return mapPatientProfile(assertValidPatientProfile(raw));
    }, options);

    return {
      success: true,
      message: "Patient profile updated successfully.",
      data,
    };
  },
};
