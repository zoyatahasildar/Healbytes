import type {
  PatientAppointmentStatus,
  PatientConsultationType,
  PatientDashboardAppointment,
} from "./patient-dashboard.types";

/**
 * Reuse the verified patient appointment domain model across dashboard and appointments modules.
 */
export type PatientAppointment = PatientDashboardAppointment;

export type PatientDoctorSlotStatus =
  | "AVAILABLE"
  | "REQUESTED"
  | "BOOKED"
  | "BLOCKED";

/* -------------------------------------------------------------------------- */
/*                                Backend DTOs                                */
/* -------------------------------------------------------------------------- */

export interface BackendDoctorSlotDto {
  id: number;
  doctor_id?: number;
  date: string;
  start_time: string;
  end_time: string;
  slot_duration: number;
  status: string;
  created_at?: string;
}

export interface BackendDoctorProfileSummaryDto {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  specialization: string;
  qualification: string;
  experience_years: number;
  consultation_fee: string | number;
  profile_image?: string | null;
  bio?: string | null;
  clinic_address?: string | null;
  consultation_modes: string[];
  verification_status: string;
  available_slots?: BackendDoctorSlotDto[];
  created_at: string;
  updated_at: string;
}

export interface BackendAppointmentCancelPayload {
  reason?: string;
}

export interface BackendAppointmentReschedulePayload {
  new_slot_id?: number;
  reschedule_requested_date?: string;
  reschedule_requested_time?: string;
  reason?: string;
}

/* -------------------------------------------------------------------------- */
/*                           Frontend Domain Models                           */
/* -------------------------------------------------------------------------- */

export interface PatientDoctorAvailableSlot {
  id: number;
  doctorId: number | null;
  date: string;
  startTime: string;
  endTime: string;
  slotDuration: number;
  status: PatientDoctorSlotStatus;
  createdAt: string | null;
}

export interface PatientDoctorSummary {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  phone: string;
  specialization: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  profileImage: string | null;
  bio: string | null;
  clinicAddress: string | null;
  consultationModes: PatientConsultationType[];
  verificationStatus: string;
  availableSlots: PatientDoctorAvailableSlot[];
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/*                          Query, Filter & Mutation                          */
/* -------------------------------------------------------------------------- */

export type PatientAppointmentCategory =
  | "upcoming"
  | "completed"
  | "cancelled_rejected"
  | "all";

export interface PatientAppointmentFilterOptions {
  category?: PatientAppointmentCategory;
  status?: PatientAppointmentStatus | "ALL";
  consultationType?: PatientConsultationType | "ALL";
  search?: string;
  date?: string;
  now?: Date | string;
  timeZone?: string;
  sortDirection?: "asc" | "desc";
}

export interface PatientAppointmentListParams {
  status?: PatientAppointmentStatus;
}

export interface PatientAppointmentCancelRequest {
  reason?: string;
}

export interface PatientAppointmentRescheduleRequest {
  newSlotId?: number;
  rescheduleRequestedDate?: string;
  rescheduleRequestedTime?: string;
  reason?: string;
}
