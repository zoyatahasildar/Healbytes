import {
  isValidPatientId,
  normalizeMedicalRecordCategory,
} from "@/lib/doctor-patients.validators";
import { ApiClientError, apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  DoctorPatientRecord,
  DoctorPatientsAdapter,
  ListDoctorPatientsParams,
  MedicalRecordCategory,
  PaginatedResponse,
  PatientMedicalRecord,
} from "@/types";

/**
 * Isolated backend endpoint assumptions awaiting Member 3's final API contract.
 */
export const PATIENTS_ENDPOINTS = {
  list: "/doctors/me/patients",
  detail: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}`,
  medicalRecords: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}/medical-records`,
} as const;

function normalizeRecord(record: PatientMedicalRecord): PatientMedicalRecord {
  const normalized = normalizeMedicalRecordCategory(record.category);
  return {
    ...record,
    category: normalized.category,
    classificationStatus: normalized.classificationStatus,
  };
}

function assertValidPatientIdOrThrow(patientId: string): void {
  if (!isValidPatientId(patientId)) {
    throw new ApiClientError(
      {
        message: "Invalid patient identifier.",
        code: "INVALID_PATIENT_ID",
        statusCode: 400,
      },
      400
    );
  }
}

export const apiDoctorPatientsAdapter: DoctorPatientsAdapter = {
  async listPatients(
    params?: ListDoctorPatientsParams,
    token?: string
  ): Promise<ApiResponse<PaginatedResponse<DoctorPatientRecord>>> {
    const response = await apiClient.get<
      ApiResponse<PaginatedResponse<DoctorPatientRecord>>
    >(PATIENTS_ENDPOINTS.list, {
      params: params ? { ...params } : undefined,
      token,
    });

    return {
      ...response,
      data: {
        ...response.data,
        items: response.data.items.map((patient) => ({
          ...patient,
          medicalRecords: (patient.medicalRecords ?? []).map(normalizeRecord),
        })),
      },
    };
  },

  async getPatientById(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPatientRecord>> {
    assertValidPatientIdOrThrow(patientId);
    const response = await apiClient.get<ApiResponse<DoctorPatientRecord>>(
      PATIENTS_ENDPOINTS.detail(patientId),
      { token }
    );

    return {
      ...response,
      data: {
        ...response.data,
        medicalRecords: (response.data.medicalRecords ?? []).map(
          normalizeRecord
        ),
      },
    };
  },

  async getPatientMedicalRecords(
    patientId: string,
    category?: MedicalRecordCategory | "all",
    token?: string
  ): Promise<ApiResponse<PatientMedicalRecord[]>> {
    assertValidPatientIdOrThrow(patientId);
    const response = await apiClient.get<ApiResponse<PatientMedicalRecord[]>>(
      PATIENTS_ENDPOINTS.medicalRecords(patientId),
      {
        params: category && category !== "all" ? { category } : undefined,
        token,
      }
    );

    return {
      ...response,
      data: (response.data ?? []).map(normalizeRecord),
    };
  },
};
