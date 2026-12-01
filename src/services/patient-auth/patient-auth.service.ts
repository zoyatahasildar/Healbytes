import { env } from "@/lib/env";
import { ApiClientError } from "@/services/api/client";
import type {
  ApiResponse,
  HydratedPatientPayload,
  PatientAuthSession,
  PatientLoginRequest,
  PatientRegisterRequest,
} from "@/types";
import type { PatientAuthAdapter } from "./patient-auth.adapter";
import { apiPatientAuthAdapter } from "./patient-auth.api.adapter";
import { mockPatientAuthAdapter } from "./patient-auth.mock.adapter";

/**
 * Isolated storage key for the Patient Portal session.
 * Never shared with `healbytes_doctor_auth_session_v1`.
 */
export const PATIENT_SESSION_STORAGE_KEY =
  "healbytes_patient_auth_session_v1";

export function clearStoredPatientSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PATIENT_SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(PATIENT_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted browser environments.
  }
}

export function readStoredPatientAccessToken(): string | null {
  if (typeof window === "undefined") return null;

  const tryRead = (storage: Storage): string | null => {
    try {
      const raw = storage.getItem(PATIENT_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "accessToken" in parsed &&
        typeof parsed.accessToken === "string" &&
        parsed.accessToken.trim().length > 0
      ) {
        return parsed.accessToken;
      }
      return null;
    } catch {
      return null;
    }
  };

  return tryRead(window.localStorage) ?? tryRead(window.sessionStorage);
}

function assertPatientSession(
  response: ApiResponse<PatientAuthSession>
): ApiResponse<PatientAuthSession> {
  if (
    !response.data ||
    !response.data.accessToken ||
    response.data.user?.role !== "PATIENT"
  ) {
    throw new ApiClientError(
      {
        message: "Patient role verification failed.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }
  return response;
}

function assertHydratedPatient(
  response: ApiResponse<HydratedPatientPayload>
): ApiResponse<HydratedPatientPayload> {
  if (!response.data || response.data.user?.role !== "PATIENT") {
    throw new ApiClientError(
      {
        message: "Patient role verification failed.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }
  return response;
}

const activePatientAuthAdapter: PatientAuthAdapter = env.useMockAuth
  ? mockPatientAuthAdapter
  : apiPatientAuthAdapter;

/**
 * Active patient authentication service facade.
 * Enforces PATIENT role verification and guarantees token cleanup on logout.
 */
export const patientAuthService: PatientAuthAdapter = {
  async login(
    payload: PatientLoginRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    const response = await activePatientAuthAdapter.login(payload);
    return assertPatientSession(response);
  },

  async register(
    payload: PatientRegisterRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    const response = await activePatientAuthAdapter.register(payload);
    return assertPatientSession(response);
  },

  async getCurrentPatient(
    token?: string
  ): Promise<ApiResponse<HydratedPatientPayload>> {
    const response = await activePatientAuthAdapter.getCurrentPatient(token);
    return assertHydratedPatient(response);
  },

  async refreshSession(
    refreshToken: string
  ): Promise<ApiResponse<PatientAuthSession>> {
    const response =
      await activePatientAuthAdapter.refreshSession(refreshToken);
    return assertPatientSession(response);
  },

  async logout(token?: string): Promise<ApiResponse<null>> {
    try {
      if (!token) {
        return {
          success: true,
          message: "Logged out successfully.",
          data: null,
        };
      }
      return await activePatientAuthAdapter.logout(token);
    } finally {
      clearStoredPatientSession();
    }
  },
};

export type { PatientAuthAdapter } from "./patient-auth.adapter";
