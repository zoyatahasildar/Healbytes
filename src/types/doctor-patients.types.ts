import type { ApiResponse, PaginatedResponse } from "./common";
import type { AppointmentSummary, ConsultationMode } from "./doctor-appointments.types";
import type { PatientSummary } from "./doctor";

export type MedicalRecordCategory =
  | "laboratory_report"
  | "diagnostic_report"
  | "oncology_report"
  | "cancer_related_report"
  | "biopsy_report"
  | "histopathology_report"
  | "prescription"
  | "medication_order"
  | "other"
  | "unclassified";

export type PatientStatus = "active" | "follow_up" | "inactive";

export type PatientDirectoryFilter =
  | "all"
  | "active"
  | "follow_up"
  | "with_records"
  | "with_upcoming";

export type PatientDirectorySort =
  | "name_asc"
  | "name_desc"
  | "recent_visit_desc"
  | "next_appointment_asc";

export interface PatientContactInfo {
  phoneNumber?: string;
  email?: string;
  isContactAuthorized: boolean;
}

export interface MedicalDocumentFileReference {
  documentId: string;
  fileName: string;
  mimeType?: string;
  sizeLabel?: string;
  storageKey?: string;
  downloadEndpoint?: string;
}

export interface PatientMedicalRecord {
  id: string;
  patientId: string;
  doctorId: string;
  title: string;
  category: MedicalRecordCategory;
  classificationStatus: "classified" | "unclassified";
  recordedAt: string;
  uploadedBy?: string;
  sourceFacility?: string;
  summary?: string;
  fileReference?: MedicalDocumentFileReference;
}

export interface PatientConsultationSummary {
  id: string;
  date: string;
  mode: ConsultationMode;
  chiefComplaint: string;
  assessment?: string;
}

export interface PatientPrescriptionSummary {
  id: string;
  prescribedAt: string;
  medicationName: string;
  dosage: string;
  status: "active" | "completed";
}

export interface PatientClinicalNote {
  id: string;
  recordedAt: string;
  authorName: string;
  summary: string;
}

export interface DoctorPatientRecord extends PatientSummary {
  patientCode?: string;
  authorizedDoctorIds: string[];
  dateOfBirth?: string;
  nextAppointmentAt?: string;
  status?: PatientStatus;
  contact?: PatientContactInfo;
  appointmentHistory: AppointmentSummary[];
  consultations: PatientConsultationSummary[];
  prescriptions: PatientPrescriptionSummary[];
  clinicalNotes: PatientClinicalNote[];
  medicalRecords: PatientMedicalRecord[];
}

export interface ListDoctorPatientsParams {
  search?: string;
  filter?: PatientDirectoryFilter;
  sort?: PatientDirectorySort;
  page?: number;
  pageSize?: number;
}

export interface DoctorPatientsAdapter {
  listPatients(
    params?: ListDoctorPatientsParams,
    token?: string
  ): Promise<ApiResponse<PaginatedResponse<DoctorPatientRecord>>>;

  getPatientById(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPatientRecord>>;

  getPatientMedicalRecords(
    patientId: string,
    category?: MedicalRecordCategory | "all",
    token?: string
  ): Promise<ApiResponse<PatientMedicalRecord[]>>;
}
