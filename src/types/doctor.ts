import type {
  AppointmentStatus,
  AppointmentSummary,
  ConsultationMode,
} from "./doctor-appointments.types";

export type { AppointmentStatus, AppointmentSummary, ConsultationMode };

export interface DoctorProfile {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  specialization: string;
  qualifications?: string;
  licenseNumber?: string;
  hospitalAffiliation?: string;
  yearsOfExperience?: number;
  consultationFee?: number;
  bio?: string;
  avatarUrl?: string;
  isAvailable: boolean;
  isOnline?: boolean;
  isVerified: boolean;
  isProfileComplete: boolean;
}

export interface UpdateDoctorProfileRequest {
  fullName: string;
  phoneNumber: string;
  specialization: string;
  qualifications: string;
  licenseNumber: string;
  hospitalAffiliation?: string;
  yearsOfExperience: number;
  consultationFee: number;
  bio: string;
  isAvailable: boolean;
}

export interface PatientSummary {
  id: string;
  fullName: string;
  age?: number;
  gender?: string;
  lastVisitAt?: string;
  primaryCondition?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  category: "appointment" | "message" | "system" | "payout";
}

export interface DashboardStats {
  todayAppointments: number;
  activePatients: number;
  pendingPrescriptions: number;
  monthlyEarnings: number;
}
