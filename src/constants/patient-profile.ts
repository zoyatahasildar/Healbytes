import type { SelectOption } from "@/types";

export const PATIENT_PROFILE_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 150,
  phoneMax: 30,
  genderMax: 30,
  bloodGroupMax: 10,
  emergencyContactMax: 100,
  addressMax: 500,
} as const;

export const PATIENT_GENDER_OPTIONS: readonly SelectOption[] = [
  { value: "", label: "Prefer not to specify" },
  { value: "Female", label: "Female" },
  { value: "Male", label: "Male" },
  { value: "Other", label: "Other" },
  { value: "Prefer not to say", label: "Prefer not to say" },
];

export const PATIENT_BLOOD_GROUP_OPTIONS: readonly SelectOption[] = [
  { value: "", label: "Not specified" },
  { value: "A+", label: "A+" },
  { value: "A-", label: "A-" },
  { value: "B+", label: "B+" },
  { value: "B-", label: "B-" },
  { value: "AB+", label: "AB+" },
  { value: "AB-", label: "AB-" },
  { value: "O+", label: "O+" },
  { value: "O-", label: "O-" },
];

function buildOptionsWithPreservedValue(
  baseOptions: readonly SelectOption[],
  currentValue?: string | null
): SelectOption[] {
  const trimmed = currentValue?.trim();
  if (!trimmed) {
    return [...baseOptions];
  }

  const hasExactMatch = baseOptions.some((option) => option.value === trimmed);
  if (hasExactMatch) {
    return [...baseOptions];
  }

  return [...baseOptions, { value: trimmed, label: `${trimmed} (saved)` }];
}

/**
 * Returns gender select options while preserving any existing unknown value
 * returned by the backend so editing unrelated fields does not overwrite it.
 */
export function getPatientGenderOptions(
  currentValue?: string | null
): SelectOption[] {
  return buildOptionsWithPreservedValue(PATIENT_GENDER_OPTIONS, currentValue);
}

/**
 * Returns blood-group select options while preserving any existing unknown value
 * returned by the backend so editing unrelated fields does not overwrite it.
 */
export function getPatientBloodGroupOptions(
  currentValue?: string | null
): SelectOption[] {
  return buildOptionsWithPreservedValue(
    PATIENT_BLOOD_GROUP_OPTIONS,
    currentValue
  );
}
