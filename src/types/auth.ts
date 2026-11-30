import type { DoctorProfile } from "./doctor";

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
  doctor: DoctorProfile;
  requiresProfileSetup: boolean;
}

export interface ForgotPasswordResponse {
  email: string;
  sentAt: string;
}
