import { apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  DoctorAuthSession,
  DoctorLoginRequest,
  DoctorProfile,
  DoctorProfileSetupRequest,
  DoctorRegisterRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
} from "@/types";
import type { DoctorAuthAdapter } from "./auth.adapter";

/**
 * Placeholder route map awaiting final backend contract from Member 3.
 * Update only these paths and payload mappings when the backend API is ready.
 */
const AUTH_ENDPOINTS = {
  login: "/auth/doctor/login",
  register: "/auth/doctor/register",
  forgotPassword: "/auth/doctor/forgot-password",
  profileSetup: "/doctors/me/profile-setup",
  currentDoctor: "/doctors/me",
  logout: "/auth/logout",
} as const;

export const apiDoctorAuthAdapter: DoctorAuthAdapter = {
  login: (payload: DoctorLoginRequest) =>
    apiClient.post<ApiResponse<DoctorAuthSession>>(
      AUTH_ENDPOINTS.login,
      payload
    ),

  register: (payload: DoctorRegisterRequest) =>
    apiClient.post<ApiResponse<DoctorAuthSession>>(
      AUTH_ENDPOINTS.register,
      payload
    ),

  forgotPassword: (payload: ForgotPasswordRequest) =>
    apiClient.post<ApiResponse<ForgotPasswordResponse>>(
      AUTH_ENDPOINTS.forgotPassword,
      payload
    ),

  completeProfileSetup: (
    payload: DoctorProfileSetupRequest,
    token?: string
  ) =>
    apiClient.patch<ApiResponse<DoctorProfile>>(
      AUTH_ENDPOINTS.profileSetup,
      payload,
      { token }
    ),

  getCurrentDoctor: (token?: string) =>
    apiClient.get<ApiResponse<DoctorProfile>>(AUTH_ENDPOINTS.currentDoctor, {
      token,
    }),

  logout: (token?: string) =>
    apiClient.post<ApiResponse<null>>(AUTH_ENDPOINTS.logout, undefined, {
      token,
    }),
};
