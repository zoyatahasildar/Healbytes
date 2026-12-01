import type {
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
} from "./patient-appointments.types";
import type { PatientConsultationType } from "./patient-dashboard.types";

/**
 * Reuse the verified doctor profile summary contract where existing consumers
 * require the full backend doctor payload.
 */
export type PatientDoctorProfile = PatientDoctorSummary;

/**
 * Privacy-safe directory representation for doctor browsing/cards.
 * Explicitly omits `email` and `phone` contact fields and aliases `userId` as `doctorId`.
 * Note: `doctorId` always represents the doctor's `user_id` (not `DoctorProfile.id`).
 */
export type PatientDoctorDirectoryItem = Omit<
  PatientDoctorSummary,
  "email" | "phone"
> & {
  doctorId: number;
};

/**
 * Grouped available slots by calendar date (`YYYY-MM-DD`).
 */
export interface PatientDoctorSlotGroup {
  date: string;
  slots: PatientDoctorAvailableSlot[];
}

/* -------------------------------------------------------------------------- */
/*                          Query & Filter Contracts                          */
/* -------------------------------------------------------------------------- */

export interface PatientDoctorListParams {
  skip?: number;
  limit?: number;
}

export interface PatientDoctorSearchParams {
  name?: string;
  specialization?: string;
  minFee?: number;
  maxFee?: number;
  consultationMode?: PatientConsultationType;
  availableDate?: string;
}

export interface PatientDoctorDiscoveryFilters {
  query?: string;
  specialization?: string;
  minFee?: number;
  maxFee?: number;
  consultationMode?: PatientConsultationType | "ALL";
  availableDate?: string;
}

export interface PatientDoctorAvailableSlotsParams {
  slotDate?: string;
}

export interface BackendDoctorListQueryParams {
  skip?: number;
  limit?: number;
}

export interface BackendDoctorSearchQueryParams {
  name?: string;
  specialization?: string;
  min_fee?: number;
  max_fee?: number;
  consultation_mode?: PatientConsultationType;
  available_date?: string;
}

export interface BackendDoctorAvailableSlotsQueryParams {
  slot_date?: string;
}

/* -------------------------------------------------------------------------- */
/*                        Appointment Booking Contracts                       */
/* -------------------------------------------------------------------------- */

export interface PatientAppointmentCreateRequest {
  /**
   * Doctor's `user_id` (not `DoctorProfile.id`).
   */
  doctorId: number;
  availabilitySlotId: number;
  consultationType: PatientConsultationType;
  reasonForVisit?: string;
}

export interface BackendAppointmentCreatePayload {
  doctor_id: number;
  availability_slot_id: number;
  consultation_type: PatientConsultationType;
  reason_for_visit?: string;
}
