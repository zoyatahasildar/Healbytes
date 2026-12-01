import { env } from "@/lib/env";
import { assertPatientRoleExpectation } from "@/services/patient-auth/patient-auth-retry";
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
import { apiPatientProfileAdapter } from "./patient-profile.api.adapter";
import { mockPatientProfileAdapter } from "./patient-profile.mock.adapter";

const activePatientProfileAdapter: PatientProfileAdapter = env.useMockAuth
  ? mockPatientProfileAdapter
  : apiPatientProfileAdapter;

/**
 * Active patient profile service facade.
 * Adapter selection follows `env.useMockAuth` (`NEXT_PUBLIC_USE_MOCK_AUTH=false` for live API).
 */
export const patientProfileService: PatientProfileAdapter = {
  async getProfile(
    options?: PatientProfileRequestOptions
  ): Promise<ApiResponse<PatientProfile>> {
    assertPatientRoleExpectation(options);
    return activePatientProfileAdapter.getProfile(options);
  },

  async updateProfile(
    payload: PatientProfileUpdateRequest,
    options?: PatientProfileUpdateOptions
  ): Promise<ApiResponse<PatientProfile>> {
    assertPatientRoleExpectation(options);
    return activePatientProfileAdapter.updateProfile(payload, options);
  },
};

export type {
  PatientProfileAdapter,
  PatientProfileRequestOptions,
  PatientProfileUpdateOptions,
} from "./patient-profile.adapter";
export {
  assertValidPatientProfile,
  buildBackendPatientProfileUpdatePayload,
  mapPatientProfile,
  normalizeOptionalProfileString,
} from "./patient-profile.mapper";
