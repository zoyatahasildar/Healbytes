import type { PatientAuthenticatedRequestOptions } from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  PatientProfile,
  PatientProfileUpdateRequest,
} from "@/types";

export type PatientProfileRequestOptions = PatientAuthenticatedRequestOptions;

export interface PatientProfileUpdateOptions
  extends PatientProfileRequestOptions {
  /**
   * Optional saved baseline profile used to omit unchanged fields from the PUT payload.
   */
  baselineProfile?: PatientProfile | null;
}

export interface PatientProfileAdapter {
  getProfile(
    options?: PatientProfileRequestOptions
  ): Promise<ApiResponse<PatientProfile>>;

  updateProfile(
    payload: PatientProfileUpdateRequest,
    options?: PatientProfileUpdateOptions
  ): Promise<ApiResponse<PatientProfile>>;
}
