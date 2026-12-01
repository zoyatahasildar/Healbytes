import {
  isPositiveIntegerId,
  serializeAvailableSlotsQueryParams,
  serializeDoctorListQueryParams,
  serializeDoctorSearchQueryParams,
} from "@/lib/patient-doctors.helpers";
import { ApiClientError, apiClient } from "@/services/api/client";
import {
  assertAndMapDoctorSummary,
  assertAvailableSlotsArray,
  assertDoctorSummariesArray,
} from "@/services/patient-appointments/patient-appointments.mapper";
import type {
  ApiResponse,
  PatientDoctorAvailableSlot,
  PatientDoctorAvailableSlotsParams,
  PatientDoctorListParams,
  PatientDoctorSearchParams,
  PatientDoctorSummary,
} from "@/types";
import type {
  PatientDoctorsAdapter,
  PatientDoctorsRequestOptions,
} from "./patient-doctors.adapter";

/**
 * Verified public FastAPI endpoints from `origin/backend`.
 * None of these endpoints require patient authentication.
 */
export const PATIENT_DOCTORS_ENDPOINTS = {
  list: "/doctors",
  search: "/doctors/search",
  detail: (doctorId: number) =>
    `/doctors/${encodeURIComponent(String(doctorId))}`,
  availableSlots: (doctorId: number) =>
    `/doctors/${encodeURIComponent(String(doctorId))}/available-slots`,
} as const;

function assertPositiveDoctorId(doctorId: number): void {
  if (!isPositiveIntegerId(doctorId)) {
    throw new ApiClientError(
      {
        message: "Invalid doctor identifier.",
        code: "INVALID_DOCTOR_ID",
        statusCode: 400,
      },
      400
    );
  }
}

export const apiPatientDoctorsAdapter: PatientDoctorsAdapter = {
  async listDoctors(
    params?: PatientDoctorListParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    const queryParams = serializeDoctorListQueryParams(params);
    const raw = await apiClient.get<unknown>(PATIENT_DOCTORS_ENDPOINTS.list, {
      params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
      signal: options?.signal,
    });

    return {
      success: true,
      data: assertDoctorSummariesArray(raw),
    };
  },

  async searchDoctors(
    params?: PatientDoctorSearchParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    const queryParams = serializeDoctorSearchQueryParams(params);
    const raw = await apiClient.get<unknown>(PATIENT_DOCTORS_ENDPOINTS.search, {
      params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
      signal: options?.signal,
    });

    return {
      success: true,
      data: assertDoctorSummariesArray(raw),
    };
  },

  async getDoctorById(
    doctorId: number,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    assertPositiveDoctorId(doctorId);

    const raw = await apiClient.get<unknown>(
      PATIENT_DOCTORS_ENDPOINTS.detail(doctorId),
      {
        signal: options?.signal,
      }
    );

    return {
      success: true,
      data: assertAndMapDoctorSummary(raw),
    };
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    params?: PatientDoctorAvailableSlotsParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    assertPositiveDoctorId(doctorId);

    const queryParams = serializeAvailableSlotsQueryParams(params);
    const raw = await apiClient.get<unknown>(
      PATIENT_DOCTORS_ENDPOINTS.availableSlots(doctorId),
      {
        params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
        signal: options?.signal,
      }
    );

    return {
      success: true,
      data: assertAvailableSlotsArray(raw, doctorId),
    };
  },
};
