import type {
  ApiResponse,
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

/**
 * Contract for doctor authentication operations.
 * Both the temporary mock adapter and the live backend API adapter implement
 * this interface so swapping adapters requires zero UI changes.
 */
export interface DoctorAuthAdapter {
  login(payload: DoctorLoginRequest): Promise<ApiResponse<DoctorAuthSession>>;

  register(
    payload: DoctorRegisterRequest
  ): Promise<ApiResponse<DoctorAuthSession>>;

  forgotPassword(
    payload: ForgotPasswordRequest
  ): Promise<ApiResponse<ForgotPasswordResponse>>;

  resetPassword?(payload: ResetPasswordRequest): Promise<ApiResponse<null>>;

  changePassword?(
    payload: ChangePasswordRequest,
    token?: string
  ): Promise<ApiResponse<null>>;

  completeProfileSetup(
    payload: DoctorProfileSetupRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>>;

  getCurrentDoctor(token?: string): Promise<ApiResponse<DoctorProfile>>;

  refreshSession?(refreshToken: string): Promise<ApiResponse<DoctorAuthSession>>;

  logout(token?: string): Promise<ApiResponse<null>>;
}
