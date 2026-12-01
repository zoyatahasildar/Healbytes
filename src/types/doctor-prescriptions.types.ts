import type { ApiResponse } from "./common";

export type PrescriptionStatus = "draft" | "issued" | "cancelled" | "expired";

export type PrescriptionFilterStatus = "all" | PrescriptionStatus;

export type PrescriptionSortOrder = "newest" | "oldest";

export type MedicineAdministrationRoute =
  | "oral"
  | "topical"
  | "intravenous"
  | "intramuscular"
  | "subcutaneous"
  | "inhalation"
  | "ophthalmic"
  | "otic"
  | "sublingual"
  | "other";

export type FoodTimingInstruction =
  | "before_food"
  | "after_food"
  | "with_food"
  | "empty_stomach"
  | "anytime";

export interface PrescriptionMedicineItem {
  id: string;
  medicineName: string;
  strength: string;
  dosage: string;
  route: MedicineAdministrationRoute;
  frequency: string;
  duration: string;
  quantity: string;
  foodTiming: FoodTimingInstruction;
  instructions?: string;
}

export interface PrescriptionAuditEntry {
  id: string;
  action:
    | "created_draft"
    | "updated_draft"
    | "issued"
    | "cancelled"
    | "amended_copy";
  timestamp: string;
  actorName: string;
  note?: string;
}

export interface DoctorPrescription {
  id: string;
  prescriptionCode: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialization?: string;
  doctorLicenseNumber?: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  diagnosis: string;
  clinicalNotes?: string;
  investigationRefs: string[];
  generalInstructions?: string;
  medicines: PrescriptionMedicineItem[];
  status: PrescriptionStatus;
  prescribedAt: string;
  issuedAt?: string;
  expiresAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  supersedesPrescriptionId?: string;
  auditLog: PrescriptionAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SavePrescriptionPayload {
  patientId: string;
  appointmentId?: string;
  diagnosis: string;
  clinicalNotes?: string;
  investigationRefs: string[];
  generalInstructions?: string;
  medicines: PrescriptionMedicineItem[];
}

export interface CancelPrescriptionPayload {
  reason?: string;
}

export interface ListDoctorPrescriptionsParams {
  search?: string;
  status?: PrescriptionFilterStatus;
  date?: string;
  sort?: PrescriptionSortOrder;
}

export interface PrescriptionOverviewMetrics {
  total: number;
  draft: number;
  issued: number;
  cancelled: number;
  expired: number;
}

export interface DoctorPrescriptionsAdapter {
  listPrescriptions(
    params?: ListDoctorPrescriptionsParams,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>>;

  getPrescriptionById(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  listPatientPrescriptions(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>>;

  createDraft(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  updateDraft(
    prescriptionId: string,
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  issuePrescription(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  createAndIssuePrescription(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  cancelPrescription(
    prescriptionId: string,
    payload: CancelPrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;

  createAmendmentDraft(
    sourcePrescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>>;
}
