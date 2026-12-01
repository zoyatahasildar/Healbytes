import type { PatientAuthenticatedRequestOptions } from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  PatientAppointment,
  PatientAppointmentCancelRequest,
  PatientAppointmentCreateRequest,
  PatientAppointmentListParams,
  PatientAppointmentRescheduleRequest,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
} from "@/types";

export type PatientAppointmentsRequestOptions =
  PatientAuthenticatedRequestOptions;

export interface PatientAppointmentsAdapter {
  listAppointments(
    params?: PatientAppointmentListParams,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment[]>>;

  getAppointmentById(
    appointmentId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>>;

  createAppointment(
    payload: PatientAppointmentCreateRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>>;

  cancelAppointment(
    appointmentId: number,
    payload?: PatientAppointmentCancelRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>>;

  rescheduleAppointment(
    appointmentId: number,
    payload: PatientAppointmentRescheduleRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>>;

  getDoctorAvailableSlots(
    doctorId: number,
    slotDate?: string,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>>;

  getDoctorSummary(
    doctorId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>>;
}
