import type { PatientProfileField, PatientProfileFormValues } from "@/lib/validators";
import type { PatientProfile } from "@/types";

export const PATIENT_PROFILE_API_FIELD_MAP: Record<string, PatientProfileField> = {
  full_name: "fullName",
  phone: "phoneNumber",
  date_of_birth: "dateOfBirth",
  gender: "gender",
  blood_group: "bloodGroup",
  address: "address",
  emergency_contact: "emergencyContact",
  medical_notes: "medicalNotes",
};

const FORM_FIELDS: readonly PatientProfileField[] = [
  "fullName",
  "phoneNumber",
  "dateOfBirth",
  "gender",
  "bloodGroup",
  "address",
  "emergencyContact",
  "medicalNotes",
];

function normalizeDisplayValue(value?: string | null): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : "";
}

/**
 * Converts a PatientProfile domain model into controlled form values,
 * normalizing empty/null optional fields to empty strings for display.
 */
export function toPatientProfileFormValues(
  profile: PatientProfile | null | undefined
): PatientProfileFormValues {
  return {
    fullName: profile?.fullName ?? "",
    phoneNumber: profile?.phoneNumber ?? "",
    dateOfBirth: normalizeDisplayValue(profile?.dateOfBirth),
    gender: normalizeDisplayValue(profile?.gender),
    bloodGroup: normalizeDisplayValue(profile?.bloodGroup),
    address: normalizeDisplayValue(profile?.address),
    emergencyContact: normalizeDisplayValue(profile?.emergencyContact),
    medicalNotes: normalizeDisplayValue(profile?.medicalNotes),
  };
}

/**
 * Detects whether any editable field differs from the latest saved baseline.
 */
export function isPatientProfileFormDirty(
  values: PatientProfileFormValues,
  baseline: PatientProfileFormValues
): boolean {
  return FORM_FIELDS.some((field) => values[field] !== baseline[field]);
}

/**
 * Formats an ISO profile timestamp deterministically in UTC so SSR and client
 * hydration output always match, or in an explicit timezone when supplied.
 */
export function formatProfileTimestamp(
  isoTimestamp?: string | null,
  timeZone = "UTC"
): string | null {
  if (!isoTimestamp || !isoTimestamp.trim()) {
    return null;
  }

  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);

  return timeZone === "UTC" ? `${formatted} UTC` : formatted;
}
