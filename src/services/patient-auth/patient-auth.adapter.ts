import type {
  ApiResponse,
  HydratedPatientPayload,
  PatientAuthSession,
  PatientLoginRequest,
  PatientRegisterRequest,
} from "@/types";

/**
 * Contract for patient authentication operations.
 * Both the temporary mock adapter and the live FastAPI backend adapter
 * implement this interface cleanly without impacting Doctor Portal auth.
 */
export interface PatientAuthAdapter {
  login(
    payload: PatientLoginRequest
  ): Promise<ApiResponse<PatientAuthSession>>;

  register(
    payload: PatientRegisterRequest
  ): Promise<ApiResponse<PatientAuthSession>>;

  getCurrentPatient(
    token?: string
  ): Promise<ApiResponse<HydratedPatientPayload>>;

  refreshSession(
    refreshToken: string
  ): Promise<ApiResponse<PatientAuthSession>>;

  logout(token?: string): Promise<ApiResponse<null>>;
}
