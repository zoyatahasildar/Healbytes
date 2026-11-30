import type {
  DoctorPatientRecord,
  MedicalDocumentFileReference,
  MedicalRecordCategory,
  PatientDirectoryFilter,
  PatientDirectorySort,
  PatientMedicalRecord,
} from "@/types";

export const MEDICAL_RECORD_CATEGORY_META: {
  key: MedicalRecordCategory;
  label: string;
}[] = [
  { key: "laboratory_report", label: "Laboratory reports" },
  { key: "diagnostic_report", label: "Diagnostic reports" },
  { key: "oncology_report", label: "Oncology reports" },
  { key: "cancer_related_report", label: "Cancer-related reports" },
  { key: "biopsy_report", label: "Biopsy reports" },
  { key: "histopathology_report", label: "Histopathology reports" },
  { key: "prescription", label: "Prescriptions" },
  { key: "medication_order", label: "Medication orders" },
  { key: "other", label: "Other medical documents" },
  { key: "unclassified", label: "Unclassified" },
];

const CATEGORY_LABEL_MAP = new Map<MedicalRecordCategory, string>(
  MEDICAL_RECORD_CATEGORY_META.map((item) => [item.key, item.label])
);

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;

export function isValidPatientId(patientId: string): boolean {
  return VALID_ID_REGEX.test(patientId.trim());
}

export function isValidDocumentReference(
  ref?: MedicalDocumentFileReference
): boolean {
  if (!ref) return false;
  if (!VALID_ID_REGEX.test(ref.documentId.trim())) return false;
  if (!ref.fileName.trim() || ref.fileName.includes("..")) return false;
  if (ref.downloadEndpoint) {
    const trimmed = ref.downloadEndpoint.trim().toLowerCase();
    if (
      trimmed.startsWith("javascript:") ||
      trimmed.startsWith("data:") ||
      trimmed.startsWith("vbscript:")
    ) {
      return false;
    }
  }
  return true;
}

export function getMedicalRecordCategoryLabel(
  category: MedicalRecordCategory
): string {
  return CATEGORY_LABEL_MAP.get(category) ?? "Unclassified";
}

/**
 * Normalizes a backend-provided category without guessing or classifying
 * unlabelled documents client-side.
 */
export function normalizeMedicalRecordCategory(
  rawCategory?: string
): {
  category: MedicalRecordCategory;
  classificationStatus: "classified" | "unclassified";
} {
  if (!rawCategory) {
    return { category: "unclassified", classificationStatus: "unclassified" };
  }

  const normalized = rawCategory.trim().toLowerCase() as MedicalRecordCategory;
  if (normalized === "unclassified" || !CATEGORY_LABEL_MAP.has(normalized)) {
    return { category: "unclassified", classificationStatus: "unclassified" };
  }

  return { category: normalized, classificationStatus: "classified" };
}

export function isDoctorAuthorizedForPatient(
  patient: Pick<DoctorPatientRecord, "authorizedDoctorIds">,
  doctorId: string
): boolean {
  if (!doctorId.trim()) return false;
  return patient.authorizedDoctorIds.includes(doctorId);
}

export function filterAuthorizedRecordsForDoctor(
  records: PatientMedicalRecord[],
  doctorId: string,
  patientId: string
): PatientMedicalRecord[] {
  if (!doctorId.trim() || !isValidPatientId(patientId)) return [];
  return records.filter(
    (rec) => rec.doctorId === doctorId && rec.patientId === patientId
  );
}

export function filterPatientMedicalRecords(
  records: PatientMedicalRecord[],
  category: MedicalRecordCategory | "all"
): PatientMedicalRecord[] {
  const sorted = [...records].sort(
    (a, b) =>
      new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
  );
  if (category === "all") return sorted;
  return sorted.filter((rec) => rec.category === category);
}

export function filterAndSortDoctorPatients(
  patients: DoctorPatientRecord[],
  options: {
    search?: string;
    filter?: PatientDirectoryFilter;
    sort?: PatientDirectorySort;
  }
): DoctorPatientRecord[] {
  const search = options.search?.trim().toLowerCase() ?? "";
  const filter = options.filter ?? "all";
  const sort = options.sort ?? "name_asc";

  const filtered = patients.filter((patient) => {
    if (search) {
      const nameMatch = patient.fullName.toLowerCase().includes(search);
      const idMatch = patient.id.toLowerCase().includes(search);
      const codeMatch = (patient.patientCode ?? "")
        .toLowerCase()
        .includes(search);
      if (!nameMatch && !idMatch && !codeMatch) {
        return false;
      }
    }

    switch (filter) {
      case "active":
        return patient.status === "active";
      case "follow_up":
        return patient.status === "follow_up";
      case "with_records":
        return patient.medicalRecords.length > 0;
      case "with_upcoming":
        return Boolean(patient.nextAppointmentAt);
      case "all":
      default:
        return true;
    }
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case "name_desc":
        return b.fullName.localeCompare(a.fullName);
      case "recent_visit_desc": {
        const aMs = a.lastVisitAt ? new Date(a.lastVisitAt).getTime() : 0;
        const bMs = b.lastVisitAt ? new Date(b.lastVisitAt).getTime() : 0;
        return bMs - aMs;
      }
      case "next_appointment_asc": {
        const aMs = a.nextAppointmentAt
          ? new Date(a.nextAppointmentAt).getTime()
          : Number.POSITIVE_INFINITY;
        const bMs = b.nextAppointmentAt
          ? new Date(b.nextAppointmentAt).getTime()
          : Number.POSITIVE_INFINITY;
        return aMs - bMs;
      }
      case "name_asc":
      default:
        return a.fullName.localeCompare(b.fullName);
    }
  });
}
