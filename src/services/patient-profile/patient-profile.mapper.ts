import { PATIENT_PROFILE_LIMITS } from "@/constants/patient-profile";
import { isValidPastOrTodayDate, isValidPhoneNumber } from "@/lib/validators";
import { ApiClientError } from "@/services/api/client";
import type {
  BackendPatientProfileResponse,
  BackendPatientProfileUpdatePayload,
  PatientProfile,
  PatientProfileUpdateRequest,
} from "@/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidId(value: unknown): value is number | string {
  return (
    (typeof value === "number" && Number.isFinite(value)) ||
    isNonEmptyString(value)
  );
}

function isNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === "string";
}

export function normalizeOptionalProfileString(
  value?: string | null
): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function assertValidPatientProfile(
  raw: unknown
): BackendPatientProfileResponse {
  if (!isRecord(raw)) {
    throw new ApiClientError(
      {
        message: "Invalid patient profile payload received from server.",
        code: "INVALID_PROFILE_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  if (
    !isValidId(raw.id) ||
    !isValidId(raw.user_id) ||
    !isNonEmptyString(raw.full_name) ||
    !isNonEmptyString(raw.email) ||
    typeof raw.phone !== "string" ||
    !isNullableString(raw.date_of_birth) ||
    !isNullableString(raw.gender) ||
    !isNullableString(raw.blood_group) ||
    !isNullableString(raw.address) ||
    !isNullableString(raw.emergency_contact) ||
    !isNullableString(raw.medical_notes) ||
    !isNullableString(raw.created_at) ||
    !isNullableString(raw.updated_at)
  ) {
    throw new ApiClientError(
      {
        message: "Malformed patient profile payload received from server.",
        code: "INVALID_PROFILE_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  return raw as unknown as BackendPatientProfileResponse;
}

export function mapPatientProfile(
  dto: BackendPatientProfileResponse
): PatientProfile {
  return {
    id: dto.id,
    userId: dto.user_id,
    fullName: dto.full_name.trim(),
    email: dto.email.trim(),
    phoneNumber: dto.phone.trim(),
    dateOfBirth: normalizeOptionalProfileString(dto.date_of_birth),
    gender: normalizeOptionalProfileString(dto.gender),
    bloodGroup: normalizeOptionalProfileString(dto.blood_group),
    address: normalizeOptionalProfileString(dto.address),
    emergencyContact: normalizeOptionalProfileString(dto.emergency_contact),
    medicalNotes: normalizeOptionalProfileString(dto.medical_notes),
    createdAt: normalizeOptionalProfileString(dto.created_at),
    updatedAt: normalizeOptionalProfileString(dto.updated_at),
  };
}

function throwValidationError(
  field: string,
  message: string
): never {
  throw new ApiClientError(
    {
      message: "Request validation failed.",
      code: "VALIDATION_ERROR",
      statusCode: 422,
      details: { [field]: [message] },
    },
    422
  );
}

/**
 * Validates and constructs a backend-compatible PUT /patients/me/profile payload:
 * - Trims full_name and phone before validating and submitting.
 * - Rejects whitespace-only full_name or phone.
 * - Never emits null values or empty string date_of_birth.
 * - Omits undefined fields and fields unchanged relative to `baseline`.
 */
export function buildBackendPatientProfileUpdatePayload(
  payload: PatientProfileUpdateRequest,
  baseline?: PatientProfile | null
): BackendPatientProfileUpdatePayload {
  const wire: BackendPatientProfileUpdatePayload = {};

  if (payload.fullName !== undefined) {
    if (typeof payload.fullName !== "string") {
      throwValidationError("full_name", "Full name must be a valid string.");
    }
    const trimmedName = payload.fullName.trim();
    if (!trimmedName) {
      throwValidationError(
        "full_name",
        "Full name is required and cannot be whitespace-only."
      );
    }
    if (
      trimmedName.length < PATIENT_PROFILE_LIMITS.fullNameMin ||
      trimmedName.length > PATIENT_PROFILE_LIMITS.fullNameMax
    ) {
      throwValidationError(
        "full_name",
        `Full name must be between ${PATIENT_PROFILE_LIMITS.fullNameMin} and ${PATIENT_PROFILE_LIMITS.fullNameMax} characters.`
      );
    }
    if (!baseline || trimmedName !== baseline.fullName.trim()) {
      wire.full_name = trimmedName;
    }
  }

  if (payload.phoneNumber !== undefined) {
    if (typeof payload.phoneNumber !== "string") {
      throwValidationError("phone", "Phone number must be a valid string.");
    }
    const trimmedPhone = payload.phoneNumber.trim();
    if (!trimmedPhone) {
      throwValidationError(
        "phone",
        "Phone number is required and cannot be whitespace-only."
      );
    }
    if (trimmedPhone.length > PATIENT_PROFILE_LIMITS.phoneMax) {
      throwValidationError(
        "phone",
        `Phone number must not exceed ${PATIENT_PROFILE_LIMITS.phoneMax} characters.`
      );
    }
    if (!isValidPhoneNumber(trimmedPhone)) {
      throwValidationError(
        "phone",
        "Enter a valid phone number (10 to 15 digits)."
      );
    }
    if (!baseline || trimmedPhone !== baseline.phoneNumber.trim()) {
      wire.phone = trimmedPhone;
    }
  }

  if (payload.dateOfBirth !== undefined && payload.dateOfBirth !== null) {
    if (typeof payload.dateOfBirth !== "string") {
      throwValidationError(
        "date_of_birth",
        "Date of birth must be a YYYY-MM-DD date string."
      );
    }
    const trimmedDob = payload.dateOfBirth.trim();
    const baselineDob = (baseline?.dateOfBirth ?? "").trim();

    if (trimmedDob.length === 0) {
      if (baselineDob.length > 0) {
        throwValidationError(
          "date_of_birth",
          "Date of birth cannot be cleared once set."
        );
      }
    } else {
      if (!isValidPastOrTodayDate(trimmedDob)) {
        throwValidationError(
          "date_of_birth",
          "Enter a valid date of birth that is not in the future."
        );
      }
      if (!baseline || trimmedDob !== baselineDob) {
        wire.date_of_birth = trimmedDob;
      }
    }
  }

  const optionalTextFields: Array<{
    camelKey:
      | "gender"
      | "bloodGroup"
      | "address"
      | "emergencyContact"
      | "medicalNotes";
    snakeKey:
      | "gender"
      | "blood_group"
      | "address"
      | "emergency_contact"
      | "medical_notes";
    label: string;
    maxLength?: number;
  }> = [
    {
      camelKey: "gender",
      snakeKey: "gender",
      label: "Gender",
      maxLength: PATIENT_PROFILE_LIMITS.genderMax,
    },
    {
      camelKey: "bloodGroup",
      snakeKey: "blood_group",
      label: "Blood group",
      maxLength: PATIENT_PROFILE_LIMITS.bloodGroupMax,
    },
    {
      camelKey: "address",
      snakeKey: "address",
      label: "Address",
      maxLength: PATIENT_PROFILE_LIMITS.addressMax,
    },
    {
      camelKey: "emergencyContact",
      snakeKey: "emergency_contact",
      label: "Emergency contact",
      maxLength: PATIENT_PROFILE_LIMITS.emergencyContactMax,
    },
    {
      camelKey: "medicalNotes",
      snakeKey: "medical_notes",
      label: "Medical notes",
    },
  ];

  for (const field of optionalTextFields) {
    const rawValue = payload[field.camelKey];
    if (rawValue === undefined || rawValue === null) {
      continue;
    }
    if (typeof rawValue !== "string") {
      throwValidationError(
        field.snakeKey,
        `${field.label} must be a valid string.`
      );
    }

    const trimmed = rawValue.trim();
    if (field.maxLength !== undefined && trimmed.length > field.maxLength) {
      throwValidationError(
        field.snakeKey,
        `${field.label} must not exceed ${field.maxLength} characters.`
      );
    }

    const baseValue = (baseline?.[field.camelKey] ?? "").trim();
    if (baseline) {
      if (trimmed !== baseValue) {
        wire[field.snakeKey] = trimmed;
      }
    } else if (trimmed.length > 0) {
      wire[field.snakeKey] = trimmed;
    }
  }

  return wire;
}
