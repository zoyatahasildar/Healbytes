export type HealBytesUserRole = "PATIENT" | "DOCTOR";

export interface PatientUser {
  id: number | string;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: "PATIENT";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientProfile {
  id: number | string;
  userId: number | string;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  address?: string;
  emergencyContact?: string;
  medicalNotes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PatientLoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface PatientRegisterRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  address?: string;
  emergencyContact?: string;
}

export interface PatientProfileUpdateRequest {
  fullName?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  address?: string;
  emergencyContact?: string;
  medicalNotes?: string;
}

export interface PatientAuthSession {
  accessToken: string;
  refreshToken?: string;
  tokenType: "bearer";
  expiresIn?: number;
  user: PatientUser;
  profile: PatientProfile;
}

export interface HydratedPatientPayload {
  user: PatientUser;
  profile: PatientProfile;
}

/**
 * Wire DTO shapes matching the FastAPI backend (`origin/backend`).
 */
export interface BackendUserResponse {
  id: number | string;
  full_name: string;
  email: string;
  phone: string;
  role: HealBytesUserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BackendTokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  user: BackendUserResponse;
}

export interface BackendPatientProfileResponse {
  id: number | string;
  user_id: number | string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth?: string | null;
  gender?: string | null;
  blood_group?: string | null;
  address?: string | null;
  emergency_contact?: string | null;
  medical_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BackendPatientRegisterPayload {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  emergency_contact?: string;
}

export interface BackendPatientProfileUpdatePayload {
  full_name?: string;
  phone?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  emergency_contact?: string;
  medical_notes?: string;
}

export interface BackendMessageResponse {
  success: boolean;
  message: string;
  data?: unknown;
}
