import { env } from "@/lib/env";
import { assertPatientRoleExpectation } from "@/services/patient-auth/patient-auth-retry";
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
import type {
  PatientAppointmentsAdapter,
  PatientAppointmentsRequestOptions,
} from "./patient-appointments.adapter";
import { apiPatientAppointmentsAdapter } from "./patient-appointments.api.adapter";
import { mockPatientAppointmentsAdapter } from "./patient-appointments.mock.adapter";

const activePatientAppointmentsAdapter: PatientAppointmentsAdapter =
  env.useMockAuth
    ? mockPatientAppointmentsAdapter
    : apiPatientAppointmentsAdapter;

/**
 * Active patient appointments service facade.
 * Enforces PATIENT role checks and delegates to mock or live API adapter.
 */
export const patientAppointmentsService: PatientAppointmentsAdapter = {
  async listAppointments(
    params?: PatientAppointmentListParams,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment[]>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.listAppointments(params, options);
  },

  async getAppointmentById(
    appointmentId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.getAppointmentById(
      appointmentId,
      options
    );
  },

  async createAppointment(
    payload: PatientAppointmentCreateRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.createAppointment(payload, options);
  },

  async cancelAppointment(
    appointmentId: number,
    payload?: PatientAppointmentCancelRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.cancelAppointment(
      appointmentId,
      payload,
      options
    );
  },

  async rescheduleAppointment(
    appointmentId: number,
    payload: PatientAppointmentRescheduleRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.rescheduleAppointment(
      appointmentId,
      payload,
      options
    );
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    slotDate?: string,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.getDoctorAvailableSlots(
      doctorId,
      slotDate,
      options
    );
  },

  async getDoctorSummary(
    doctorId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    assertPatientRoleExpectation(options);
    return activePatientAppointmentsAdapter.getDoctorSummary(doctorId, options);
  },
};

export type {
  PatientAppointmentsAdapter,
  PatientAppointmentsRequestOptions,
} from "./patient-appointments.adapter";
export {
  assertAndMapAppointment,
  assertAndMapAvailableSlot,
  assertAndMapDoctorSummary,
  assertAndMapParticipant,
  assertAppointmentsArray,
  assertAvailableSlotsArray,
  assertDoctorSummariesArray,
  buildBackendCancelPayload,
  buildBackendCreateAppointmentPayload,
  buildBackendReschedulePayload,
} from "./patient-appointments.mapper";
