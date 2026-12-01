import { parseIsoDateOnly } from "@/lib/patient-dashboard.helpers";
import { ApiClientError, apiClient } from "@/services/api/client";
import { executeWithAuthRetry } from "@/services/patient-auth/patient-auth-retry";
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
import {
  assertAndMapAppointment,
  assertAndMapDoctorSummary,
  assertAppointmentsArray,
  assertAvailableSlotsArray,
  buildBackendCancelPayload,
  buildBackendCreateAppointmentPayload,
  buildBackendReschedulePayload,
} from "./patient-appointments.mapper";

/**
 * Verified FastAPI endpoints from `origin/backend`.
 */
export const PATIENT_APPOINTMENTS_ENDPOINTS = {
  create: "/appointments",
  listMy: "/appointments/my",
  detail: (appointmentId: number) =>
    `/appointments/${encodeURIComponent(String(appointmentId))}`,
  cancel: (appointmentId: number) =>
    `/appointments/${encodeURIComponent(String(appointmentId))}/cancel`,
  reschedule: (appointmentId: number) =>
    `/appointments/${encodeURIComponent(String(appointmentId))}/reschedule`,
  doctorSummary: (doctorId: number) =>
    `/doctors/${encodeURIComponent(String(doctorId))}`,
  doctorAvailableSlots: (doctorId: number) =>
    `/doctors/${encodeURIComponent(String(doctorId))}/available-slots`,
} as const;

function assertPositiveIntegerId(
  id: number,
  code: "INVALID_APPOINTMENT_ID" | "INVALID_DOCTOR_ID",
  label: string
): void {
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiClientError(
      {
        message: `Invalid ${label} identifier.`,
        code,
        statusCode: 400,
      },
      400
    );
  }
}

export const apiPatientAppointmentsAdapter: PatientAppointmentsAdapter = {
  async listAppointments(
    params?: PatientAppointmentListParams,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment[]>> {
    const queryParams = params?.status ? { status: params.status } : undefined;

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.get<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.listMy,
        {
          token: activeToken,
          params: queryParams,
          signal,
        }
      );
      return assertAppointmentsArray(raw);
    }, options);

    return {
      success: true,
      data,
    };
  },

  async getAppointmentById(
    appointmentId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.get<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.detail(appointmentId),
        {
          token: activeToken,
          signal,
        }
      );
      return assertAndMapAppointment(raw);
    }, options);

    return {
      success: true,
      data,
    };
  },

  async createAppointment(
    payload: PatientAppointmentCreateRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    const wirePayload = buildBackendCreateAppointmentPayload(payload);

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.post<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.create,
        wirePayload,
        {
          token: activeToken,
          signal,
        }
      );
      return assertAndMapAppointment(raw);
    }, options);

    return {
      success: true,
      message: "Appointment request submitted successfully.",
      data,
    };
  },

  async cancelAppointment(
    appointmentId: number,
    payload?: PatientAppointmentCancelRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );
    const wirePayload = buildBackendCancelPayload(payload);

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.post<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.cancel(appointmentId),
        wirePayload,
        {
          token: activeToken,
          signal,
        }
      );
      return assertAndMapAppointment(raw);
    }, options);

    return {
      success: true,
      message: "Appointment cancelled successfully.",
      data,
    };
  },

  async rescheduleAppointment(
    appointmentId: number,
    payload: PatientAppointmentRescheduleRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );
    const wirePayload = buildBackendReschedulePayload(payload);

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.post<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.reschedule(appointmentId),
        wirePayload,
        {
          token: activeToken,
          signal,
        }
      );
      return assertAndMapAppointment(raw);
    }, options);

    return {
      success: true,
      message:
        data.status === "RESCHEDULE_REQUESTED"
          ? "Reschedule request submitted for doctor review."
          : "Appointment updated.",
      data,
    };
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    slotDate?: string,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    assertPositiveIntegerId(doctorId, "INVALID_DOCTOR_ID", "doctor");

    const trimmedDate = slotDate?.trim();
    if (trimmedDate && !parseIsoDateOnly(trimmedDate)) {
      throw new ApiClientError(
        {
          message: "Invalid slot date filter (expected YYYY-MM-DD).",
          code: "VALIDATION_ERROR",
          statusCode: 422,
          details: {
            slot_date: ["Invalid slot date filter (expected YYYY-MM-DD)."],
          },
        },
        422
      );
    }

    const queryParams = trimmedDate ? { slot_date: trimmedDate } : undefined;

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.get<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.doctorAvailableSlots(doctorId),
        {
          token: activeToken,
          params: queryParams,
          signal,
        }
      );
      return assertAvailableSlotsArray(raw, doctorId);
    }, options);

    return {
      success: true,
      data,
    };
  },

  async getDoctorSummary(
    doctorId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    assertPositiveIntegerId(doctorId, "INVALID_DOCTOR_ID", "doctor");

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.get<unknown>(
        PATIENT_APPOINTMENTS_ENDPOINTS.doctorSummary(doctorId),
        {
          token: activeToken,
          signal,
        }
      );
      return assertAndMapDoctorSummary(raw);
    }, options);

    return {
      success: true,
      data,
    };
  },
};
