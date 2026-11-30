import { isValidPatientId } from "./doctor-patients.validators";
import type {
  DoctorPrescription,
  FoodTimingInstruction,
  MedicineAdministrationRoute,
  PrescriptionFilterStatus,
  PrescriptionMedicineItem,
  PrescriptionOverviewMetrics,
  PrescriptionSortOrder,
  PrescriptionStatus,
  SavePrescriptionPayload,
  SelectOption,
} from "@/types";

export const MEDICINE_ROUTE_OPTIONS: SelectOption<MedicineAdministrationRoute>[] =
  [
    { label: "Oral", value: "oral" },
    { label: "Topical", value: "topical" },
    { label: "Intravenous (IV)", value: "intravenous" },
    { label: "Intramuscular (IM)", value: "intramuscular" },
    { label: "Subcutaneous (SC)", value: "subcutaneous" },
    { label: "Inhalation", value: "inhalation" },
    { label: "Ophthalmic", value: "ophthalmic" },
    { label: "Otic", value: "otic" },
    { label: "Sublingual", value: "sublingual" },
    { label: "Other", value: "other" },
  ];

export const FOOD_TIMING_OPTIONS: SelectOption<FoodTimingInstruction>[] = [
  { label: "After food", value: "after_food" },
  { label: "Before food", value: "before_food" },
  { label: "With food", value: "with_food" },
  { label: "Empty stomach", value: "empty_stomach" },
  { label: "Anytime", value: "anytime" },
];

const ROUTE_LABEL_MAP = new Map(
  MEDICINE_ROUTE_OPTIONS.map((item) => [item.value, item.label])
);
const FOOD_LABEL_MAP = new Map(
  FOOD_TIMING_OPTIONS.map((item) => [item.value, item.label])
);

const VALID_RX_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;

export function isValidPrescriptionId(prescriptionId: string): boolean {
  return VALID_RX_ID_REGEX.test(prescriptionId.trim());
}

export function getMedicineRouteLabel(
  route: MedicineAdministrationRoute
): string {
  return ROUTE_LABEL_MAP.get(route) ?? route;
}

export function getFoodTimingLabel(timing: FoodTimingInstruction): string {
  return FOOD_LABEL_MAP.get(timing) ?? timing;
}

export function canEditPrescription(status: PrescriptionStatus): boolean {
  return status === "draft";
}

export function canIssuePrescription(status: PrescriptionStatus): boolean {
  return status === "draft";
}

export function canCancelPrescription(status: PrescriptionStatus): boolean {
  return status === "draft" || status === "issued";
}

export function canAmendPrescription(status: PrescriptionStatus): boolean {
  return status === "issued" || status === "expired";
}

export interface MedicineItemErrors {
  medicineName?: string;
  strength?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  quantity?: string;
}

export interface PrescriptionValidationResult {
  isValid: boolean;
  patientIdError?: string;
  diagnosisError?: string;
  medicinesListError?: string;
  medicineErrors: Record<string, MedicineItemErrors>;
  clinicalNotesError?: string;
  generalInstructionsError?: string;
}

export function validateMedicineItem(
  item: PrescriptionMedicineItem
): MedicineItemErrors {
  const errors: MedicineItemErrors = {};

  if (!item.medicineName.trim()) {
    errors.medicineName = "Medicine name is required.";
  }
  if (!item.strength.trim()) {
    errors.strength = "Strength is required (e.g., 500 mg).";
  }
  if (!item.dosage.trim()) {
    errors.dosage = "Dosage is required (e.g., 1 tablet).";
  }
  if (!item.frequency.trim()) {
    errors.frequency = "Frequency is required (e.g., Twice daily).";
  }
  if (!item.duration.trim()) {
    errors.duration = "Duration is required (e.g., 7 days).";
  }
  if (!item.quantity.trim()) {
    errors.quantity = "Quantity is required (e.g., 14 tablets).";
  }

  return errors;
}

export function validateSavePrescriptionPayload(
  payload: SavePrescriptionPayload
): PrescriptionValidationResult {
  const medicineErrors: Record<string, MedicineItemErrors> = {};
  let patientIdError: string | undefined;
  let diagnosisError: string | undefined;
  let medicinesListError: string | undefined;
  let clinicalNotesError: string | undefined;
  let generalInstructionsError: string | undefined;

  if (!payload.patientId.trim() || !isValidPatientId(payload.patientId)) {
    patientIdError = "Select a valid authorized patient.";
  }

  if (!payload.diagnosis.trim()) {
    diagnosisError = "Diagnosis is required.";
  } else if (payload.diagnosis.trim().length < 3) {
    diagnosisError = "Diagnosis must be at least 3 characters.";
  }

  if (payload.clinicalNotes && payload.clinicalNotes.trim().length > 1500) {
    clinicalNotesError = "Clinical notes must not exceed 1,500 characters.";
  }

  if (
    payload.generalInstructions &&
    payload.generalInstructions.trim().length > 1000
  ) {
    generalInstructionsError =
      "Additional instructions must not exceed 1,000 characters.";
  }

  if (!payload.medicines || payload.medicines.length === 0) {
    medicinesListError = "Add at least one medicine entry.";
  } else {
    for (const item of payload.medicines) {
      const itemErrs = validateMedicineItem(item);
      if (Object.keys(itemErrs).length > 0) {
        medicineErrors[item.id] = itemErrs;
      }
    }
  }

  const isValid =
    !patientIdError &&
    !diagnosisError &&
    !medicinesListError &&
    !clinicalNotesError &&
    !generalInstructionsError &&
    Object.keys(medicineErrors).length === 0;

  return {
    isValid,
    patientIdError,
    diagnosisError,
    medicinesListError,
    medicineErrors,
    clinicalNotesError,
    generalInstructionsError,
  };
}

function getIsoDatePart(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return "";
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function filterAndSortPrescriptions(
  prescriptions: DoctorPrescription[],
  options: {
    search?: string;
    status?: PrescriptionFilterStatus;
    date?: string;
    sort?: PrescriptionSortOrder;
  }
): DoctorPrescription[] {
  const search = options.search?.trim().toLowerCase() ?? "";
  const status = options.status ?? "all";
  const dateFilter = options.date?.trim() ?? "";
  const sort = options.sort ?? "newest";

  const filtered = prescriptions.filter((rx) => {
    if (status !== "all" && rx.status !== status) {
      return false;
    }

    if (dateFilter) {
      const effectiveDate = getIsoDatePart(rx.issuedAt || rx.prescribedAt);
      if (effectiveDate !== dateFilter) {
        return false;
      }
    }

    if (search) {
      const patientMatch = rx.patientName.toLowerCase().includes(search);
      const codeMatch = rx.prescriptionCode.toLowerCase().includes(search);
      const idMatch = rx.id.toLowerCase().includes(search);
      const diagMatch = rx.diagnosis.toLowerCase().includes(search);
      if (!patientMatch && !codeMatch && !idMatch && !diagMatch) {
        return false;
      }
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    const aMs = new Date(a.issuedAt || a.prescribedAt).getTime();
    const bMs = new Date(b.issuedAt || b.prescribedAt).getTime();
    return sort === "oldest" ? aMs - bMs : bMs - aMs;
  });
}

export function computePrescriptionMetrics(
  prescriptions: DoctorPrescription[]
): PrescriptionOverviewMetrics {
  return {
    total: prescriptions.length,
    draft: prescriptions.filter((p) => p.status === "draft").length,
    issued: prescriptions.filter((p) => p.status === "issued").length,
    cancelled: prescriptions.filter((p) => p.status === "cancelled").length,
    expired: prescriptions.filter((p) => p.status === "expired").length,
  };
}
