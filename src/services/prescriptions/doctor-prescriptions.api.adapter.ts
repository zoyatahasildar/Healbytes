import { isValidPatientId } from "@/lib/doctor-patients.validators";
import { isValidPrescriptionId } from "@/lib/doctor-prescriptions.validators";
import { ApiClientError, apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  CancelPrescriptionPayload,
  DoctorPrescription,
  DoctorPrescriptionsAdapter,
  ListDoctorPrescriptionsParams,
  SavePrescriptionPayload,
} from "@/types";

/**
 * Isolated backend endpoint assumptions awaiting Member 3's final API contract.
 */
export const PRESCRIPTIONS_ENDPOINTS = {
  list: "/doctors/me/prescriptions",
  detail: (prescriptionId: string) =>
    `/doctors/me/prescriptions/${encodeURIComponent(prescriptionId)}`,
  byPatient: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}/prescriptions`,
  createDraft: "/doctors/me/prescriptions",
  updateDraft: (prescriptionId: string) =>
    `/doctors/me/prescriptions/${encodeURIComponent(prescriptionId)}`,
  issue: (prescriptionId: string) =>
    `/doctors/me/prescriptions/${encodeURIComponent(prescriptionId)}/issue`,
  createAndIssue: "/doctors/me/prescriptions/issue",
  cancel: (prescriptionId: string) =>
    `/doctors/me/prescriptions/${encodeURIComponent(prescriptionId)}/cancel`,
  amend: (prescriptionId: string) =>
    `/doctors/me/prescriptions/${encodeURIComponent(prescriptionId)}/amend`,
} as const;

function assertValidRxId(prescriptionId: string): void {
  if (!isValidPrescriptionId(prescriptionId)) {
    throw new ApiClientError(
      {
        message: "Invalid prescription identifier.",
        code: "INVALID_PRESCRIPTION_ID",
        statusCode: 400,
      },
      400
    );
  }
}

function assertValidPtId(patientId: string): void {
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

export const apiDoctorPrescriptionsAdapter: DoctorPrescriptionsAdapter = {
  listPrescriptions: (params?: ListDoctorPrescriptionsParams, token?: string) =>
    apiClient.get<ApiResponse<DoctorPrescription[]>>(
      PRESCRIPTIONS_ENDPOINTS.list,
      {
        params: params ? { ...params } : undefined,
        token,
      }
    ),

  getPrescriptionById: (prescriptionId: string, token?: string) => {
    assertValidRxId(prescriptionId);
    return apiClient.get<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.detail(prescriptionId),
      { token }
    );
  },

  listPatientPrescriptions: (patientId: string, token?: string) => {
    assertValidPtId(patientId);
    return apiClient.get<ApiResponse<DoctorPrescription[]>>(
      PRESCRIPTIONS_ENDPOINTS.byPatient(patientId),
      { token }
    );
  },

  createDraft: (payload: SavePrescriptionPayload, token?: string) => {
    assertValidPtId(payload.patientId);
    return apiClient.post<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.createDraft,
      payload,
      { token }
    );
  },

  updateDraft: (
    prescriptionId: string,
    payload: SavePrescriptionPayload,
    token?: string
  ) => {
    assertValidRxId(prescriptionId);
    assertValidPtId(payload.patientId);
    return apiClient.put<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.updateDraft(prescriptionId),
      payload,
      { token }
    );
  },

  issuePrescription: (prescriptionId: string, token?: string) => {
    assertValidRxId(prescriptionId);
    return apiClient.post<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.issue(prescriptionId),
      undefined,
      { token }
    );
  },

  createAndIssuePrescription: (
    payload: SavePrescriptionPayload,
    token?: string
  ) => {
    assertValidPtId(payload.patientId);
    return apiClient.post<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.createAndIssue,
      payload,
      { token }
    );
  },

  cancelPrescription: (
    prescriptionId: string,
    payload: CancelPrescriptionPayload,
    token?: string
  ) => {
    assertValidRxId(prescriptionId);
    return apiClient.patch<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.cancel(prescriptionId),
      payload,
      { token }
    );
  },

  createAmendmentDraft: (sourcePrescriptionId: string, token?: string) => {
    assertValidRxId(sourcePrescriptionId);
    return apiClient.post<ApiResponse<DoctorPrescription>>(
      PRESCRIPTIONS_ENDPOINTS.amend(sourcePrescriptionId),
      undefined,
      { token }
    );
  },
};
