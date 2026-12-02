import {
  isValidPatientId,
  normalizeMedicalRecordCategory,
} from "@/lib/doctor-patients.validators";
import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import type {
  ApiResponse,
  DoctorPatientRecord,
  DoctorPatientsAdapter,
  ListDoctorPatientsParams,
  MedicalRecordCategory,
  PaginatedResponse,
  PatientMedicalRecord,
} from "@/types";

export const PATIENTS_ENDPOINTS = {
  list: "/doctors/me/patients",
  detail: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}`,
  medicalRecords: (patientId: string) =>
    `/doctors/me/patients/${encodeURIComponent(patientId)}/medical-records`,
} as const;

interface BackendPatientAppointmentItem {
  id: number;
  scheduled_at: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  consultation_type: "IN_PERSON" | "VIRTUAL";
  status: string;
  reason_for_visit?: string | null;
  clinical_assessment?: string | null;
  consultation_notes?: string | null;
}

interface BackendPatientPrescriptionItem {
  id: number;
  prescription_code?: string | null;
  status: string;
  diagnosis: string;
  medication_summary: string;
  dosage: string;
  prescribed_at: string;
}

interface BackendPatientClinicalNoteItem {
  id: number;
  recorded_at: string;
  author_name: string;
  summary: string;
}

interface BackendMedicalRecordItem {
  id: number;
  patient_id: number;
  uploaded_by: number;
  appointment_id?: number | null;
  title: string;
  category?: string;
  source_facility?: string | null;
  description?: string | null;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

interface BackendDoctorPatientRecord {
  id: number;
  user_id: number;
  patient_code: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  age?: number | null;
  gender?: string | null;
  blood_group?: string | null;
  address?: string | null;
  emergency_contact?: string | null;
  medical_notes?: string | null;
  status: string;
  last_visit_at?: string | null;
  next_appointment_at?: string | null;
  total_visits: number;
  medical_records_count: number;
  prescriptions_count: number;
  appointment_history: BackendPatientAppointmentItem[];
  prescriptions: BackendPatientPrescriptionItem[];
  clinical_notes: BackendPatientClinicalNoteItem[];
  medical_records: BackendMedicalRecordItem[];
}

interface BackendPaginatedDoctorPatientsResponse {
  items: BackendDoctorPatientRecord[];
  total: number;
  page: number;
  page_size: number;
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

function mapApptStatus(rawStatus: string) {
  switch (rawStatus) {
    case "APPROVED":
      return "confirmed" as const;
    case "IN_PROGRESS":
      return "in_progress" as const;
    case "RESCHEDULE_REQUESTED":
      return "reschedule_requested" as const;
    case "RESCHEDULED":
      return "rescheduled" as const;
    case "COMPLETED":
      return "completed" as const;
    case "CANCELLED":
      return "cancelled" as const;
    case "REJECTED":
      return "rejected" as const;
    default:
      return "scheduled" as const;
  }
}

function deriveFileName(title: string, mimeType: string): string {
  const cleanTitle = title.trim() || "medical-document";
  if (/\.[a-z0-9]{2,5}$/i.test(cleanTitle)) return cleanTitle;
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("pdf")) return `${cleanTitle}.pdf`;
  if (lower.includes("png")) return `${cleanTitle}.png`;
  if (lower.includes("jpeg") || lower.includes("jpg")) return `${cleanTitle}.jpg`;
  if (lower.includes("webp")) return `${cleanTitle}.webp`;
  return cleanTitle;
}

function mapMedicalRecord(raw: BackendMedicalRecordItem): PatientMedicalRecord {
  const normalized = normalizeMedicalRecordCategory(raw.category ?? "other");
  return {
    id: String(raw.id),
    patientId: String(raw.patient_id),
    doctorId: String(raw.uploaded_by),
    title: raw.title,
    category: normalized.category,
    classificationStatus: normalized.classificationStatus,
    recordedAt: raw.created_at,
    uploadedBy:
      raw.uploaded_by === raw.patient_id
        ? "Uploaded by Patient"
        : "Uploaded by Doctor",
    sourceFacility: raw.source_facility ?? undefined,
    summary: raw.description ?? undefined,
    fileReference: raw.file_url
      ? {
          documentId: String(raw.id),
          fileName: deriveFileName(raw.title, raw.file_type),
          mimeType: raw.file_type,
          sizeLabel: `${Math.max(1, Math.round(raw.file_size / 1024))} KB`,
          downloadEndpoint: raw.file_url,
        }
      : undefined,
  };
}

function mapDoctorPatient(raw: BackendDoctorPatientRecord): DoctorPatientRecord {
  const status: DoctorPatientRecord["status"] =
    raw.status === "follow_up"
      ? "follow_up"
      : raw.status === "inactive"
        ? "inactive"
        : "active";

  return {
    id: String(raw.user_id ?? raw.id),
    patientCode: raw.patient_code,
    fullName: raw.full_name,
    age: raw.age ?? undefined,
    gender: raw.gender ?? undefined,
    lastVisitAt: raw.last_visit_at ?? undefined,
    primaryCondition: raw.medical_notes ?? undefined,
    authorizedDoctorIds: [],
    dateOfBirth: raw.date_of_birth ?? undefined,
    nextAppointmentAt: raw.next_appointment_at ?? undefined,
    status,
    contact: {
      phoneNumber: raw.phone ?? undefined,
      email: raw.email ?? undefined,
      isContactAuthorized: true,
    },
    appointmentHistory: (raw.appointment_history ?? []).map((a) => ({
      id: String(a.id),
      patientId: String(raw.user_id ?? raw.id),
      patientName: raw.full_name,
      scheduledAt: a.scheduled_at,
      durationMinutes: 30,
      mode: a.consultation_type === "VIRTUAL" ? "video" : "in_person",
      status: mapApptStatus(a.status),
      reason: a.reason_for_visit ?? undefined,
    })),
    consultations: (raw.appointment_history ?? [])
      .filter(
        (a) =>
          a.status === "COMPLETED" ||
          a.status === "IN_PROGRESS" ||
          Boolean(a.clinical_assessment || a.consultation_notes)
      )
      .map((a) => ({
        id: String(a.id),
        date: a.appointment_date,
        mode: a.consultation_type === "VIRTUAL" ? "video" : "in_person",
        chiefComplaint: a.reason_for_visit || "Clinical consultation",
        assessment:
          a.clinical_assessment || a.consultation_notes || undefined,
      })),
    prescriptions: (raw.prescriptions ?? []).map((p) => ({
      id: String(p.id),
      prescribedAt: p.prescribed_at,
      medicationName: p.medication_summary,
      dosage: p.dosage,
      status: p.status === "ISSUED" ? "active" : "completed",
    })),
    clinicalNotes: (raw.clinical_notes ?? []).map((n) => ({
      id: String(n.id),
      recordedAt: n.recorded_at,
      authorName: n.author_name,
      summary: n.summary,
    })),
    medicalRecords: (raw.medical_records ?? []).map(mapMedicalRecord),
  };
}

export const apiDoctorPatientsAdapter: DoctorPatientsAdapter = {
  async listPatients(
    params?: ListDoctorPatientsParams,
    token?: string
  ): Promise<ApiResponse<PaginatedResponse<DoctorPatientRecord>>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendPaginatedDoctorPatientsResponse>(
      PATIENTS_ENDPOINTS.list,
      {
        params: params
          ? {
              search: params.search,
              filter: params.filter,
              sort: params.sort,
              page: params.page,
              page_size: params.pageSize,
            }
          : undefined,
        token: activeToken,
      }
    );

    const totalPages = Math.max(
      1,
      Math.ceil((raw.total || 0) / Math.max(1, raw.page_size || 25))
    );

    return {
      success: true,
      data: {
        items: (raw.items ?? []).map(mapDoctorPatient),
        total: raw.total ?? 0,
        page: raw.page ?? 1,
        pageSize: raw.page_size ?? 25,
        totalPages,
      },
    };
  },

  async getPatientById(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPatientRecord>> {
    const activeToken = requireToken(token);
    assertValidPatientIdOrThrow(patientId);
    const raw = await apiClient.get<BackendDoctorPatientRecord>(
      PATIENTS_ENDPOINTS.detail(patientId),
      { token: activeToken }
    );

    return {
      success: true,
      data: mapDoctorPatient(raw),
    };
  },

  async getPatientMedicalRecords(
    patientId: string,
    category?: MedicalRecordCategory | "all",
    token?: string
  ): Promise<ApiResponse<PatientMedicalRecord[]>> {
    const activeToken = requireToken(token);
    assertValidPatientIdOrThrow(patientId);
    const rawList = await apiClient.get<BackendMedicalRecordItem[]>(
      PATIENTS_ENDPOINTS.medicalRecords(patientId),
      { token: activeToken }
    );

    const mapped = (rawList ?? []).map(mapMedicalRecord);
    const filtered =
      category && category !== "all"
        ? mapped.filter((rec) => rec.category === category)
        : mapped;

    return {
      success: true,
      data: filtered,
    };
  },
};
