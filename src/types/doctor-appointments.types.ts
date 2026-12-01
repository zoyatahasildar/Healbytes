import type { ApiResponse } from "./common";
import type { DoctorAvailabilityConfig } from "./doctor-availability.types";

/**
 * Canonical appointment status vocabulary aligned with Doctor & Patient modules.
 * - "scheduled" represents a newly booked patient request awaiting doctor approval ("Pending").
 * - "confirmed" represents a doctor-approved appointment ("Approved").
 */
export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "reschedule_requested"
  | "rescheduled"
  | "completed"
  | "cancelled"
  | "rejected";

export type ConsultationMode = "video" | "in_person" | "audio";

export type AppointmentFilterTab =
  | "all"
  | "pending"
  | "approved"
  | "upcoming"
  | "completed"
  | "cancelled"
  | "rejected";

export interface AppointmentSummary {
  id: string;
  patientId: string;
  patientName: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: ConsultationMode;
  status: AppointmentStatus;
  reason?: string;
}

export interface AppointmentPatientInfo {
  id: string;
  fullName: string;
  age?: number;
  gender?: string;
  phoneNumber?: string;
}

export interface AuthorizedMedicalRecordRef {
  id: string;
  title: string;
  recordType: "lab_report" | "prescription" | "visit_summary" | "imaging";
  recordedAt: string;
  summary?: string;
}

export interface AppointmentStatusHistoryEntry {
  id: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus;
  changedAt: string;
  actor: "patient" | "doctor" | "system";
  note?: string;
}

export interface DoctorAppointment extends AppointmentSummary {
  patient: AppointmentPatientInfo;
  availabilitySlotId?: string;
  appointmentDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  patientNotes?: string;
  meetingUrl?: string;
  proposedRescheduleAt?: string;
  statusReason?: string;
  startedAt?: string;
  completedAt?: string;
  consultationNotes?: string;
  clinicalAssessment?: string;
  authorizedRecords: AuthorizedMedicalRecordRef[];
  statusHistory: AppointmentStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentOverviewMetrics {
  total: number;
  pending: number;
  upcoming: number;
  completed: number;
}

export interface ListDoctorAppointmentsParams {
  filter?: AppointmentFilterTab;
  date?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface RejectAppointmentRequest {
  reason?: string;
}

export interface RescheduleAppointmentRequest {
  proposedAt: string;
  newSlotId?: string;
  reason?: string;
}

export interface CancelAppointmentRequest {
  reason?: string;
}

export interface AppointmentNotificationEvent {
  appointmentId: string;
  patientId: string;
  eventType:
    | "approved"
    | "rejected"
    | "reschedule_requested"
    | "cancelled"
    | "completed";
  reason?: string;
  proposedAt?: string;
}

export interface AppointmentActionResult {
  appointment: DoctorAppointment;
  notificationDispatched: boolean;
  notificationNotice: string;
}

export interface DoctorAppointmentsAdapter {
  listAppointments(
    params?: ListDoctorAppointmentsParams,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>>;

  listPendingAppointments?(
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>>;

  getAppointmentById(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>>;

  approveAppointment(
    appointmentId: string,
    availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>>;

  rejectAppointment(
    appointmentId: string,
    payload: RejectAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>>;

  requestReschedule(
    appointmentId: string,
    payload: RescheduleAppointmentRequest,
    availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>>;

  startConsultation(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>>;

  completeAppointment(
    appointmentId: string,
    token?: string,
    notes?: { consultationNotes?: string; clinicalAssessment?: string }
  ): Promise<ApiResponse<AppointmentActionResult>>;

  listConsultations?(
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>>;

  updateMeetingLink?(
    appointmentId: string,
    meetingLink: string,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>>;

  updateConsultationNotes?(
    appointmentId: string,
    notes: { consultationNotes?: string; clinicalAssessment?: string },
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>>;

  cancelAppointment(
    appointmentId: string,
    payload: CancelAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>>;
}
