import { ApiClientError, apiClient } from "@/services/api/client";
import {
  assertValidPatientProfile,
  mapPatientProfile,
} from "@/services/patient-profile/patient-profile.mapper";
import type {
  ApiResponse,
  BackendMessageResponse,
  BackendPatientRegisterPayload,
  BackendTokenResponse,
  BackendUserResponse,
  HydratedPatientPayload,
  PatientAuthSession,
  PatientLoginRequest,
  PatientRegisterRequest,
  PatientUser,
} from "@/types";
import type { PatientAuthAdapter } from "./patient-auth.adapter";

/**
 * Verified FastAPI endpoints from `origin/backend`.
 */
const PATIENT_AUTH_ENDPOINTS = {
  login: "/auth/login",
  register: "/auth/register/patient",
  currentUser: "/auth/me",
  currentProfile: "/patients/me/profile",
  refresh: "/auth/refresh",
  logout: "/auth/logout",
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidId(value: unknown): value is number | string {
  return (
    (typeof value === "number" && Number.isFinite(value)) ||
    isNonEmptyString(value)
  );
}

function assertValidPatientUser(raw: unknown): BackendUserResponse {
  if (!isRecord(raw)) {
    throw new ApiClientError(
      {
        message: "Invalid user payload received from authentication server.",
        code: "INVALID_AUTH_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  if (
    !isValidId(raw.id) ||
    !isNonEmptyString(raw.full_name) ||
    !isNonEmptyString(raw.email) ||
    typeof raw.phone !== "string" ||
    (raw.role !== "PATIENT" && raw.role !== "DOCTOR") ||
    typeof raw.is_active !== "boolean" ||
    !isNonEmptyString(raw.created_at) ||
    !isNonEmptyString(raw.updated_at)
  ) {
    throw new ApiClientError(
      {
        message: "Malformed user account payload received from server.",
        code: "INVALID_AUTH_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  if (raw.role !== "PATIENT") {
    throw new ApiClientError(
      {
        message:
          "This account is not registered as a patient. Please sign in through the Doctor Portal.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  if (!raw.is_active) {
    throw new ApiClientError(
      {
        message: "This patient account is inactive. Please contact support.",
        code: "ACCOUNT_INACTIVE",
        statusCode: 403,
      },
      403
    );
  }

  return raw as unknown as BackendUserResponse;
}

function assertValidTokenResponse(raw: unknown): BackendTokenResponse {
  if (!isRecord(raw) || !isNonEmptyString(raw.access_token)) {
    throw new ApiClientError(
      {
        message: "Invalid authentication token payload received from server.",
        code: "INVALID_AUTH_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  if (
    raw.token_type !== undefined &&
    String(raw.token_type).toLowerCase() !== "bearer"
  ) {
    throw new ApiClientError(
      {
        message: "Unsupported token type received from authentication server.",
        code: "INVALID_AUTH_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  assertValidPatientUser(raw.user);
  return raw as unknown as BackendTokenResponse;
}

function mapUser(dto: BackendUserResponse): PatientUser {
  return {
    id: dto.id,
    fullName: dto.full_name,
    email: dto.email,
    phoneNumber: dto.phone,
    role: "PATIENT",
    isActive: dto.is_active,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function buildRegisterPayload(
  payload: PatientRegisterRequest
): BackendPatientRegisterPayload {
  const body: BackendPatientRegisterPayload = {
    full_name: payload.fullName.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phoneNumber.trim(),
    password: payload.password,
  };

  if (payload.dateOfBirth?.trim()) {
    body.date_of_birth = payload.dateOfBirth.trim();
  }
  if (payload.gender?.trim()) {
    body.gender = payload.gender.trim();
  }
  if (payload.bloodGroup?.trim()) {
    body.blood_group = payload.bloodGroup.trim();
  }
  if (payload.address?.trim()) {
    body.address = payload.address.trim();
  }
  if (payload.emergencyContact?.trim()) {
    body.emergency_contact = payload.emergencyContact.trim();
  }

  return body;
}

async function fetchHydratedSession(
  tokenRes: BackendTokenResponse
): Promise<PatientAuthSession> {
  const rawProfile = await apiClient.get<unknown>(
    PATIENT_AUTH_ENDPOINTS.currentProfile,
    { token: tokenRes.access_token }
  );
  const validProfile = assertValidPatientProfile(rawProfile);

  if (String(validProfile.user_id) !== String(tokenRes.user.id)) {
    throw new ApiClientError(
      {
        message: "Patient profile does not match the authenticated user.",
        code: "INVALID_PROFILE_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  return {
    accessToken: tokenRes.access_token,
    refreshToken: tokenRes.refresh_token,
    tokenType: "bearer",
    expiresIn: tokenRes.expires_in,
    user: mapUser(tokenRes.user),
    profile: mapPatientProfile(validProfile),
  };
}

export const apiPatientAuthAdapter: PatientAuthAdapter = {
  async login(
    payload: PatientLoginRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    const rawToken = await apiClient.post<unknown>(
      PATIENT_AUTH_ENDPOINTS.login,
      {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      }
    );

    const tokenRes = assertValidTokenResponse(rawToken);
    const session = await fetchHydratedSession(tokenRes);

    return {
      success: true,
      message: "Signed in successfully.",
      data: session,
    };
  },

  async register(
    payload: PatientRegisterRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    const rawToken = await apiClient.post<unknown>(
      PATIENT_AUTH_ENDPOINTS.register,
      buildRegisterPayload(payload)
    );

    const tokenRes = assertValidTokenResponse(rawToken);
    const session = await fetchHydratedSession(tokenRes);

    return {
      success: true,
      message: "Patient account created successfully.",
      data: session,
    };
  },

  async getCurrentPatient(
    token?: string
  ): Promise<ApiResponse<HydratedPatientPayload>> {
    if (!isNonEmptyString(token)) {
      throw new ApiClientError(
        {
          message: "Authentication credentials were not provided.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    const [rawUser, rawProfile] = await Promise.all([
      apiClient.get<unknown>(PATIENT_AUTH_ENDPOINTS.currentUser, { token }),
      apiClient.get<unknown>(PATIENT_AUTH_ENDPOINTS.currentProfile, { token }),
    ]);

    const validUser = assertValidPatientUser(rawUser);
    const validProfile = assertValidPatientProfile(rawProfile);

    if (String(validProfile.user_id) !== String(validUser.id)) {
      throw new ApiClientError(
        {
          message: "Patient profile does not match the authenticated user.",
          code: "INVALID_PROFILE_RESPONSE",
          statusCode: 502,
        },
        502
      );
    }

    return {
      success: true,
      data: {
        user: mapUser(validUser),
        profile: mapPatientProfile(validProfile),
      },
    };
  },

  async refreshSession(
    refreshToken: string
  ): Promise<ApiResponse<PatientAuthSession>> {
    if (!isNonEmptyString(refreshToken)) {
      throw new ApiClientError(
        {
          message: "Refresh token is required.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    const rawToken = await apiClient.post<unknown>(
      PATIENT_AUTH_ENDPOINTS.refresh,
      { refresh_token: refreshToken }
    );

    const tokenRes = assertValidTokenResponse(rawToken);
    const session = await fetchHydratedSession(tokenRes);

    return {
      success: true,
      message: "Session refreshed successfully.",
      data: session,
    };
  },

  async logout(token?: string): Promise<ApiResponse<null>> {
    const response = await apiClient.post<BackendMessageResponse>(
      PATIENT_AUTH_ENDPOINTS.logout,
      undefined,
      { token }
    );

    return {
      success: Boolean(response?.success ?? true),
      message: response?.message || "Logged out successfully.",
      data: null,
    };
  },
};
