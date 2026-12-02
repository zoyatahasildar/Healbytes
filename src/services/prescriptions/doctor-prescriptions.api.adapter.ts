import { env } from "@/lib/env";
import { isValidPatientId } from "@/lib/doctor-patients.validators";
import { isValidPrescriptionId } from "@/lib/doctor-prescriptions.validators";
import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import type {
  ApiResponse,
  CancelPrescriptionPayload,
  DoctorPrescription,
  DoctorPrescriptionsAdapter,
  FoodTimingInstruction,
  ListDoctorPrescriptionsParams,
  MedicineAdministrationRoute,
  PrescriptionAuditEntry,
  PrescriptionMedicineItem,
  PrescriptionStatus,
  SavePrescriptionPayload,
} from "@/types";

export const PRESCRIPTIONS_ENDPOINTS = {
  list: "/doctors/me/prescriptions",
  detail: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}`,
  byPatient: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}/prescriptions`,
  create: "/prescriptions",
  updateDraft: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}`,
  issue: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}/issue`,
  cancel: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}/cancel`,
  amend: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}/amend`,
  pdf: (prescriptionId: string) =>
    `/prescriptions/${encodeURIComponent(prescriptionId)}/pdf`,
} as const;

interface BackendMedicineItem {
  id?: string | null;
  name: string;
  strength?: string | null;
  dosage: string;
  route?: string | null;
  frequency: string;
  duration: string;
  quantity?: string | null;
  food_timing?: string | null;
  instructions?: string | null;
}

interface BackendPrescriptionDoctorInfo {
  id: number;
  full_name: string;
  specialization?: string | null;
  qualification?: string | null;
}

interface BackendPrescriptionResponse {
  id: number;
  prescription_code?: string | null;
  status: string;
  doctor_id: number;
  patient_id: number;
  patient_name?: string | null;
  appointment_id?: number | null;
  diagnosis: string;
  clinical_notes?: string | null;
  investigation_refs?: string[];
  general_instructions?: string | null;
  medicines: BackendMedicineItem[];
  dosage_instructions?: string | null;
  duration?: string | null;
  additional_notes?: string | null;
  issued_at?: string | null;
  expires_at?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  supersedes_prescription_id?: number | null;
  audit_log?: Array<{
    id: string;
    action: PrescriptionAuditEntry["action"];
    timestamp: string;
    actor_name: string;
    note?: string | null;
  }>;
  doctor?: BackendPrescriptionDoctorInfo | null;
  created_at: string;
  updated_at: string;
}

function requireToken(token?: string): string {
  const activeToken = token ?? getConfiguredAccessToken() ?? undefined;
  if (!activeToken) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return activeToken;
}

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

function mapStatus(raw: string | undefined): PrescriptionStatus {
  switch ((raw ?? "ISSUED").toUpperCase()) {
    case "DRAFT":
      return "draft";
    case "CANCELLED":
      return "cancelled";
    case "EXPIRED":
      return "expired";
    default:
      return "issued";
  }
}

function mapMedicine(
  m: BackendMedicineItem,
  index: number
): PrescriptionMedicineItem {
  return {
    id: m.id || `med_${index}`,
    medicineName: m.name,
    strength: m.strength || "",
    dosage: m.dosage,
    route: (m.route || "oral") as MedicineAdministrationRoute,
    frequency: m.frequency,
    duration: m.duration,
    quantity: m.quantity || "",
    foodTiming: (m.food_timing || "after_food") as FoodTimingInstruction,
    instructions: m.instructions ?? undefined,
  };
}

function mapPrescription(
  raw: BackendPrescriptionResponse
): DoctorPrescription {
  const code = raw.prescription_code || `RX-${String(raw.id).padStart(6, "0")}`;
  return {
    id: String(raw.id),
    prescriptionCode: code,
    doctorId: String(raw.doctor_id),
    doctorName: raw.doctor?.full_name
      ? raw.doctor.full_name.startsWith("Dr.")
        ? raw.doctor.full_name
        : `Dr. ${raw.doctor.full_name}`
      : `Doctor #${raw.doctor_id}`,
    doctorSpecialization: raw.doctor?.specialization ?? undefined,
    patientId: String(raw.patient_id),
    patientCode: `PT-${String(raw.patient_id).padStart(6, "0")}`,
    patientName: raw.patient_name || `Patient #${raw.patient_id}`,
    diagnosis: raw.diagnosis,
    clinicalNotes: raw.clinical_notes ?? raw.additional_notes ?? undefined,
    investigationRefs: raw.investigation_refs ?? [],
    generalInstructions:
      raw.general_instructions ?? raw.dosage_instructions ?? undefined,
    medicines: (raw.medicines ?? []).map(mapMedicine),
    status: mapStatus(raw.status),
    prescribedAt: raw.issued_at || raw.created_at,
    issuedAt: raw.issued_at ?? undefined,
    expiresAt: raw.expires_at ?? undefined,
    cancelledAt: raw.cancelled_at ?? undefined,
    cancellationReason: raw.cancellation_reason ?? undefined,
    supersedesPrescriptionId: raw.supersedes_prescription_id
      ? String(raw.supersedes_prescription_id)
      : undefined,
    auditLog: (raw.audit_log ?? []).map((entry) => ({
      id: entry.id,
      action: entry.action,
      timestamp: entry.timestamp,
      actorName: entry.actor_name,
      note: entry.note ?? undefined,
    })),
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function buildCreateOrUpdateBody(
  payload: SavePrescriptionPayload,
  status?: "DRAFT" | "ISSUED"
) {
  const medicines = payload.medicines.map((med) => ({
    id: med.id,
    name: med.medicineName.trim(),
    strength: med.strength.trim() || undefined,
    dosage: med.dosage.trim(),
    route: med.route,
    frequency: med.frequency.trim(),
    duration: med.duration.trim(),
    quantity: med.quantity.trim() || undefined,
    food_timing: med.foodTiming,
    instructions: med.instructions?.trim() || undefined,
  }));

  const body: Record<string, unknown> = {
    patient_id: Number(payload.patientId),
    diagnosis: payload.diagnosis.trim(),
    clinical_notes: payload.clinicalNotes?.trim() || undefined,
    investigation_refs: payload.investigationRefs ?? [],
    general_instructions: payload.generalInstructions?.trim() || undefined,
    dosage_instructions: payload.generalInstructions?.trim() || undefined,
    additional_notes: payload.clinicalNotes?.trim() || undefined,
    medicines,
  };
  if (payload.appointmentId) {
    body.appointment_id = Number(payload.appointmentId);
  }
  if (status) {
    body.status = status;
  }
  return body;
}

export async function fetchPrescriptionPdfBlob(
  prescriptionId: string,
  token?: string,
  signal?: AbortSignal,
  inline = true
): Promise<{ blob: Blob; mimeType: string; filename: string }> {
  const activeToken = requireToken(token);
  const base = env.apiBaseUrl.replace(/\/+$/, "");
  const path = PRESCRIPTIONS_ENDPOINTS.pdf(prescriptionId);
  const res = await fetch(`${base}${path}${inline ? "?inline=true" : ""}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${activeToken}` },
    credentials: "include",
    signal,
  });
  if (!res.ok) {
    let message = "Unable to load prescription PDF.";
    if (res.status === 403) {
      message = "You are not authorized to access this prescription.";
    } else if (res.status === 404) {
      message = "Prescription document not found.";
    }
    throw new ApiClientError(
      {
        message,
        code: `HTTP_${res.status}`,
        statusCode: res.status,
      },
      res.status
    );
  }
  const blob = await res.blob();
  return {
    blob,
    mimeType:
      res.headers.get("content-type")?.split(";")[0]?.trim() ||
      blob.type ||
      "application/pdf",
    filename: `healbytes-prescription-${prescriptionId}.pdf`,
  };
}

export async function downloadDoctorPrescriptionPdf(
  prescriptionId: string,
  token?: string
): Promise<Blob> {
  const { blob } = await fetchPrescriptionPdfBlob(
    prescriptionId,
    token,
    undefined,
    false
  );
  return blob;
}

export const apiDoctorPrescriptionsAdapter: DoctorPrescriptionsAdapter = {
  async listPrescriptions(
    params?: ListDoctorPrescriptionsParams,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>> {
    const activeToken = requireToken(token);
    const rawList = await apiClient.get<BackendPrescriptionResponse[]>(
      PRESCRIPTIONS_ENDPOINTS.list,
      {
        params: params
          ? {
              status:
                params.status && params.status !== "all"
                  ? params.status.toUpperCase()
                  : undefined,
              search: params.search || undefined,
              sort: params.sort || undefined,
            }
          : undefined,
        token: activeToken,
      }
    );

    let mapped = (rawList ?? []).map(mapPrescription);
    if (params?.date) {
      mapped = mapped.filter((rx) =>
        (rx.issuedAt || rx.createdAt).startsWith(params.date!)
      );
    }

    return {
      success: true,
      data: mapped,
    };
  },

  async getPrescriptionById(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidRxId(prescriptionId);
    const raw = await apiClient.get<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.detail(prescriptionId),
      { token: activeToken }
    );
    return {
      success: true,
      data: mapPrescription(raw),
    };
  },

  async listPatientPrescriptions(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>> {
    const activeToken = requireToken(token);
    assertValidPtId(patientId);
    const rawList = await apiClient.get<BackendPrescriptionResponse[]>(
      PRESCRIPTIONS_ENDPOINTS.byPatient(patientId),
      { token: activeToken }
    );
    return {
      success: true,
      data: (rawList ?? []).map(mapPrescription),
    };
  },

  async createDraft(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidPtId(payload.patientId);
    const raw = await apiClient.post<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.create,
      buildCreateOrUpdateBody(payload, "DRAFT"),
      { token: activeToken }
    );
    return {
      success: true,
      message: "Prescription draft saved.",
      data: mapPrescription(raw),
    };
  },

  async updateDraft(
    prescriptionId: string,
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidRxId(prescriptionId);
    assertValidPtId(payload.patientId);
    const raw = await apiClient.put<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.updateDraft(prescriptionId),
      buildCreateOrUpdateBody(payload),
      { token: activeToken }
    );
    return {
      success: true,
      message: "Prescription draft updated.",
      data: mapPrescription(raw),
    };
  },

  async issuePrescription(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidRxId(prescriptionId);
    const raw = await apiClient.post<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.issue(prescriptionId),
      undefined,
      { token: activeToken }
    );
    return {
      success: true,
      message: "Prescription issued successfully.",
      data: mapPrescription(raw),
    };
  },

  async createAndIssuePrescription(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidPtId(payload.patientId);
    const raw = await apiClient.post<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.create,
      buildCreateOrUpdateBody(payload, "ISSUED"),
      { token: activeToken }
    );
    return {
      success: true,
      message: "Prescription created and issued.",
      data: mapPrescription(raw),
    };
  },

  async cancelPrescription(
    prescriptionId: string,
    payload: CancelPrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidRxId(prescriptionId);
    const raw = await apiClient.post<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.cancel(prescriptionId),
      { reason: payload.reason?.trim() || undefined },
      { token: activeToken }
    );
    return {
      success: true,
      message: "Prescription cancelled.",
      data: mapPrescription(raw),
    };
  },

  async createAmendmentDraft(
    sourcePrescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const activeToken = requireToken(token);
    assertValidRxId(sourcePrescriptionId);
    const raw = await apiClient.post<BackendPrescriptionResponse>(
      PRESCRIPTIONS_ENDPOINTS.amend(sourcePrescriptionId),
      undefined,
      { token: activeToken }
    );
    return {
      success: true,
      message: "Correction draft created.",
      data: mapPrescription(raw),
    };
  },
};
