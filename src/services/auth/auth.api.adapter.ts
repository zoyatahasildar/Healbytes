import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import {
  mapBackendDoctorProfile,
  type BackendDoctorProfileResponse,
} from "@/services/profile/profile.mapper";
import type {
  ApiResponse,
  BackendUserRole,
  ChangePasswordRequest,
  DoctorAuthSession,
  DoctorLoginRequest,
  DoctorProfile,
  DoctorProfileSetupRequest,
  DoctorRegisterRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordRequest,
} from "@/types";
import type { DoctorAuthAdapter } from "./auth.adapter";

const AUTH_ENDPOINTS = {
  login: "/auth/login",
  registerDoctor: "/auth/register/doctor",
  me: "/auth/me",
  refresh: "/auth/refresh",
  logout: "/auth/logout",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  changePassword: "/auth/change-password",
  myProfile: "/doctors/me/profile",
} as const;

interface BackendUserResponse {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: BackendUserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface BackendTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: BackendUserResponse;
}

interface BackendMessageResponse {
  success: boolean;
  message: string;
  data?: null;
}

function assertDoctorRole(role: string | undefined): void {
  if (role === "PATIENT") {
    throw new ApiClientError(
      {
        message:
          "This portal is restricted to doctor accounts. Patient accounts cannot sign in to the doctor dashboard.",
        code: "FORBIDDEN_ROLE",
        statusCode: 403,
      },
      403
    );
  }

  if (role !== "DOCTOR") {
    throw new ApiClientError(
      {
        message: "Doctor account privileges are required to access this portal.",
        code: "FORBIDDEN_ROLE",
        statusCode: 403,
      },
      403
    );
  }
}

async function buildDoctorSession(
  tokenResponse: BackendTokenResponse
): Promise<DoctorAuthSession> {
  assertDoctorRole(tokenResponse.user?.role);

  const profileResponse = await apiClient.get<BackendDoctorProfileResponse>(
    AUTH_ENDPOINTS.myProfile,
    {
      token: tokenResponse.access_token,
      skipAuthRefresh: true,
    }
  );

  const doctor = mapBackendDoctorProfile(profileResponse);
  const expiresInMs = Math.max(0, Number(tokenResponse.expires_in) || 0) * 1000;

  return {
    accessToken: tokenResponse.access_token,
    refreshToken: tokenResponse.refresh_token,
    expiresAt: Date.now() + expiresInMs,
    role: tokenResponse.user.role,
    doctor,
    requiresProfileSetup: !doctor.isProfileComplete,
  };
}

export const apiDoctorAuthAdapter: DoctorAuthAdapter = {
  async login(
    payload: DoctorLoginRequest
  ): Promise<ApiResponse<DoctorAuthSession>> {
    const tokenResponse = await apiClient.post<BackendTokenResponse>(
      AUTH_ENDPOINTS.login,
      {
        email: payload.email.trim(),
        password: payload.password,
      },
      { skipAuthRefresh: true }
    );

    const session = await buildDoctorSession(tokenResponse);
    return {
      success: true,
      message: "Signed in successfully.",
      data: session,
    };
  },

  async register(
    payload: DoctorRegisterRequest
  ): Promise<ApiResponse<DoctorAuthSession>> {
    const tokenResponse = await apiClient.post<BackendTokenResponse>(
      AUTH_ENDPOINTS.registerDoctor,
      {
        full_name: payload.fullName.trim(),
        email: payload.email.trim(),
        phone: payload.phoneNumber.trim(),
        password: payload.password,
        specialization: payload.specialization.trim(),
        qualification: payload.qualifications.trim(),
        experience_years: payload.yearsOfExperience,
        consultation_fee: payload.consultationFee,
        bio: payload.bio.trim() || undefined,
        consultation_modes: ["IN_PERSON", "VIRTUAL"],
      },
      { skipAuthRefresh: true }
    );

    const session = await buildDoctorSession(tokenResponse);
    return {
      success: true,
      message: "Doctor account created successfully.",
      data: session,
    };
  },

  async refreshSession(
    refreshToken: string
  ): Promise<ApiResponse<DoctorAuthSession>> {
    const tokenResponse = await apiClient.post<BackendTokenResponse>(
      AUTH_ENDPOINTS.refresh,
      { refresh_token: refreshToken },
      { skipAuthRefresh: true }
    );

    const session = await buildDoctorSession(tokenResponse);
    return {
      success: true,
      data: session,
    };
  },

  async forgotPassword(
    payload: ForgotPasswordRequest
  ): Promise<ApiResponse<ForgotPasswordResponse>> {
    const res = await apiClient.post<BackendMessageResponse>(
      AUTH_ENDPOINTS.forgotPassword,
      { email: payload.email.trim().toLowerCase() },
      { skipAuthRefresh: true }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message,
      data: {
        email: payload.email.trim().toLowerCase(),
        sentAt: new Date().toISOString(),
      },
    };
  },

  async resetPassword(payload: ResetPasswordRequest): Promise<ApiResponse<null>> {
    const res = await apiClient.post<BackendMessageResponse>(
      AUTH_ENDPOINTS.resetPassword,
      {
        token: payload.token.trim(),
        new_password: payload.newPassword,
      },
      { skipAuthRefresh: true }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Password reset successfully.",
      data: null,
    };
  },

  async changePassword(
    payload: ChangePasswordRequest,
    token?: string
  ): Promise<ApiResponse<null>> {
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
    const res = await apiClient.post<BackendMessageResponse>(
      AUTH_ENDPOINTS.changePassword,
      {
        current_password: payload.currentPassword,
        new_password: payload.newPassword,
      },
      { token: activeToken }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Password updated successfully.",
      data: null,
    };
  },

  async completeProfileSetup(
    payload: DoctorProfileSetupRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>> {
    const activeToken = token ?? getConfiguredAccessToken() ?? undefined;
    const updatedProfile = await apiClient.put<BackendDoctorProfileResponse>(
      AUTH_ENDPOINTS.myProfile,
      {
        specialization: payload.specialization.trim(),
        qualification: payload.qualifications.trim(),
        experience_years: payload.yearsOfExperience,
        consultation_fee: payload.consultationFee,
        bio: payload.bio.trim() || undefined,
      },
      { token: activeToken }
    );

    return {
      success: true,
      message: "Clinical profile updated.",
      data: mapBackendDoctorProfile(updatedProfile),
    };
  },

  async getCurrentDoctor(token?: string): Promise<ApiResponse<DoctorProfile>> {
    const initialToken = token ?? getConfiguredAccessToken() ?? undefined;
    if (!initialToken) {
      throw new ApiClientError(
        {
          message: "Authentication credentials were not provided.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    const me = await apiClient.get<BackendUserResponse>(AUTH_ENDPOINTS.me, {
      token: initialToken,
    });
    assertDoctorRole(me.role);

    const latestToken = getConfiguredAccessToken() ?? initialToken;
    const profile = await apiClient.get<BackendDoctorProfileResponse>(
      AUTH_ENDPOINTS.myProfile,
      { token: latestToken }
    );

    return {
      success: true,
      data: mapBackendDoctorProfile(profile),
    };
  },

  async logout(token?: string): Promise<ApiResponse<null>> {
    if (!token) {
      return {
        success: true,
        message: "Signed out successfully.",
        data: null,
      };
    }

    const response = await apiClient.post<BackendMessageResponse>(
      AUTH_ENDPOINTS.logout,
      undefined,
      { token, skipAuthRefresh: true }
    );

    return {
      success: Boolean(response?.success ?? true),
      message: response?.message || "Signed out successfully.",
      data: null,
    };
  },
};
