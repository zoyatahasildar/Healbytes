import type { DoctorProfile } from "./doctor";

export type BackendUserRole = "DOCTOR" | "PATIENT";

export interface DoctorLoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface DoctorRegisterRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  specialization: string;
  qualifications: string;
  yearsOfExperience: number;
  consultationFee: number;
  bio: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface DoctorProfileSetupRequest {
  specialization: string;
  qualifications: string;
  yearsOfExperience: number;
  consultationFee: number;
  bio: string;
  licenseNumber: string;
  hospitalAffiliation?: string;
}

export interface DoctorAuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  role?: BackendUserRole;
  doctor: DoctorProfile;
  requiresProfileSetup: boolean;
}

export interface ForgotPasswordResponse {
  email: string;
  sentAt: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
