import {
  getReferenceDateAndTime,
  normalizeClockTime,
  parseIsoDateOnly,
} from "@/lib/patient-dashboard.helpers";
import { ApiClientError } from "@/services/api/client";
import type {
  PatientAppointmentCreateRequest,
  PatientConsultationType,
  PatientDoctorAvailableSlot,
  PatientDoctorAvailableSlotsParams,
  PatientDoctorDirectoryItem,
  PatientDoctorDiscoveryFilters,
  PatientDoctorListParams,
  PatientDoctorSearchParams,
  PatientDoctorSlotGroup,
  PatientDoctorSummary,
} from "@/types";

export const PATIENT_BOOKING_REASON_MAX_LENGTH = 1000;
export const DOCTOR_LIST_DEFAULT_SKIP = 0;
export const DOCTOR_LIST_DEFAULT_LIMIT = 50;
export const DOCTOR_LIST_MAX_LIMIT = 100;

export const SUPPORTED_DOCTOR_CONSULTATION_MODES: readonly PatientConsultationType[] =
  ["IN_PERSON", "VIRTUAL"];

const SUPPORTED_MODE_SET: ReadonlySet<PatientConsultationType> = new Set(
  SUPPORTED_DOCTOR_CONSULTATION_MODES
);

export interface DoctorIdValidationResult {
  valid: boolean;
  error?: string;
}

export interface FeeRangeValidationResult {
  valid: boolean;
  minFeeError?: string;
  maxFeeError?: string;
  rangeError?: string;
}

export interface ConsultationModeValidationResult {
  valid: boolean;
  error?: string;
}

export interface BookingReasonValidationResult {
  valid: boolean;
  error?: string;
}

export interface BookingRequestValidationResult {
  valid: boolean;
  doctorIdError?: string;
  availabilitySlotIdError?: string;
  consultationTypeError?: string;
  reasonForVisitError?: string;
}

function createValidationError(
  message: string,
  details?: Record<string, string[]>
): ApiClientError {
  return new ApiClientError(
    {
      message,
      code: "VALIDATION_ERROR",
      statusCode: 422,
      details,
    },
    422
  );
}

/**
 * Checks whether a value is a positive integer ID.
 */
export function isPositiveIntegerId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/**
 * Validates that a doctor ID (representing `user_id`, not `DoctorProfile.id`)
 * is a positive integer.
 */
export function validateDoctorId(doctorId: number): DoctorIdValidationResult {
  if (!isPositiveIntegerId(doctorId)) {
    return {
      valid: false,
      error: "Doctor ID must be a positive integer.",
    };
  }
  return { valid: true };
}

/**
 * Validates `minFee` and `maxFee` bounds and ordering (`minFee <= maxFee`).
 */
export function validateDoctorFeeRange(
  minFee?: number,
  maxFee?: number
): FeeRangeValidationResult {
  const result: FeeRangeValidationResult = { valid: true };

  if (minFee !== undefined) {
    if (typeof minFee !== "number" || !Number.isFinite(minFee) || minFee < 0) {
      result.minFeeError = "Minimum fee must be a non-negative number.";
    }
  }

  if (maxFee !== undefined) {
    if (typeof maxFee !== "number" || !Number.isFinite(maxFee) || maxFee < 0) {
      result.maxFeeError = "Maximum fee must be a non-negative number.";
    }
  }

  if (
    !result.minFeeError &&
    !result.maxFeeError &&
    minFee !== undefined &&
    maxFee !== undefined &&
    minFee > maxFee
  ) {
    result.rangeError = "Minimum fee cannot exceed maximum fee.";
  }

  if (result.minFeeError || result.maxFeeError || result.rangeError) {
    result.valid = false;
  }

  return result;
}

/**
 * Checks if a consultation mode is valid and optionally supported by a specific doctor.
 */
export function isSupportedConsultationMode(
  mode: unknown,
  supportedModes?: readonly PatientConsultationType[]
): mode is PatientConsultationType {
  if (
    typeof mode !== "string" ||
    !SUPPORTED_MODE_SET.has(mode as PatientConsultationType)
  ) {
    return false;
  }
  if (supportedModes !== undefined) {
    return supportedModes.includes(mode as PatientConsultationType);
  }
  return true;
}

/**
 * Validates consultation mode against supported modes.
 */
export function validateConsultationMode(
  mode: unknown,
  supportedModes?: readonly PatientConsultationType[]
): ConsultationModeValidationResult {
  if (
    typeof mode !== "string" ||
    !SUPPORTED_MODE_SET.has(mode as PatientConsultationType)
  ) {
    return {
      valid: false,
      error: "Consultation mode must be IN_PERSON or VIRTUAL.",
    };
  }

  if (
    supportedModes !== undefined &&
    !supportedModes.includes(mode as PatientConsultationType)
  ) {
    return {
      valid: false,
      error: `Doctor does not support ${mode} consultations.`,
    };
  }

  return { valid: true };
}

/**
 * Validates optional booking `reasonForVisit` (maximum 1000 characters).
 */
export function validateBookingReason(
  reason?: string | null
): BookingReasonValidationResult {
  if (reason === undefined || reason === null) {
    return { valid: true };
  }
  if (typeof reason !== "string") {
    return {
      valid: false,
      error: "Reason for visit must be a string.",
    };
  }
  if (reason.trim().length > PATIENT_BOOKING_REASON_MAX_LENGTH) {
    return {
      valid: false,
      error: `Reason for visit must not exceed ${PATIENT_BOOKING_REASON_MAX_LENGTH} characters.`,
    };
  }
  return { valid: true };
}

/**
 * Validates a full appointment creation request payload.
 */
export function validateCreateAppointmentRequest(
  payload: PatientAppointmentCreateRequest,
  options: { supportedModes?: readonly PatientConsultationType[] } = {}
): BookingRequestValidationResult {
  const result: BookingRequestValidationResult = { valid: true };

  if (!isPositiveIntegerId(payload.doctorId)) {
    result.doctorIdError = "Doctor ID must be a positive integer.";
  }

  if (!isPositiveIntegerId(payload.availabilitySlotId)) {
    result.availabilitySlotIdError =
      "Availability slot ID must be a positive integer.";
  }

  const modeValidation = validateConsultationMode(
    payload.consultationType,
    options.supportedModes
  );
  if (!modeValidation.valid) {
    result.consultationTypeError = modeValidation.error;
  }

  const reasonValidation = validateBookingReason(payload.reasonForVisit);
  if (!reasonValidation.valid) {
    result.reasonForVisitError = reasonValidation.error;
  }

  if (
    result.doctorIdError ||
    result.availabilitySlotIdError ||
    result.consultationTypeError ||
    result.reasonForVisitError
  ) {
    result.valid = false;
  }

  return result;
}

/**
 * Normalizes pagination params for `GET /doctors`.
 */
export function normalizeDoctorListParams(
  params?: PatientDoctorListParams
): PatientDoctorListParams {
  const normalized: PatientDoctorListParams = {};
  if (params?.skip !== undefined) {
    normalized.skip = params.skip;
  }
  if (params?.limit !== undefined) {
    normalized.limit = params.limit;
  }
  return normalized;
}

/**
 * Normalizes search query parameters (trims text, drops empty values, uppercases valid modes).
 */
export function normalizeDoctorSearchParams(
  params?: PatientDoctorSearchParams
): PatientDoctorSearchParams {
  if (!params) return {};

  const normalized: PatientDoctorSearchParams = {};

  const trimmedName = params.name?.trim();
  if (trimmedName) {
    normalized.name = trimmedName;
  }

  const trimmedSpecialization = params.specialization?.trim();
  if (trimmedSpecialization) {
    normalized.specialization = trimmedSpecialization;
  }

  if (params.minFee !== undefined) {
    normalized.minFee = params.minFee;
  }

  if (params.maxFee !== undefined) {
    normalized.maxFee = params.maxFee;
  }

  if (params.consultationMode !== undefined) {
    const modeUpper = String(params.consultationMode).trim().toUpperCase();
    if (modeUpper) {
      normalized.consultationMode = modeUpper as PatientConsultationType;
    }
  }

  const trimmedDate = params.availableDate?.trim();
  if (trimmedDate) {
    normalized.availableDate = trimmedDate;
  }

  return normalized;
}

/**
 * Maps UI discovery filters (`query`, `"ALL"` consultation mode) into normalized search params.
 */
export function normalizeDoctorDiscoveryFilters(
  filters?: PatientDoctorDiscoveryFilters
): PatientDoctorSearchParams {
  if (!filters) return {};

  return normalizeDoctorSearchParams({
    name: filters.query,
    specialization: filters.specialization,
    minFee: filters.minFee,
    maxFee: filters.maxFee,
    consultationMode:
      filters.consultationMode && filters.consultationMode !== "ALL"
        ? filters.consultationMode
        : undefined,
    availableDate: filters.availableDate,
  });
}

/**
 * Validates and serializes pagination parameters for `GET /doctors`.
 */
export function serializeDoctorListQueryParams(
  params?: PatientDoctorListParams
): Record<string, string | number | undefined> {
  const normalized = normalizeDoctorListParams(params);
  const query: Record<string, string | number | undefined> = {};

  if (normalized.skip !== undefined) {
    if (!Number.isInteger(normalized.skip) || normalized.skip < 0) {
      throw createValidationError("skip must be a non-negative integer.", {
        skip: ["skip must be a non-negative integer."],
      });
    }
    query.skip = normalized.skip;
  }

  if (normalized.limit !== undefined) {
    if (
      !Number.isInteger(normalized.limit) ||
      normalized.limit < 1 ||
      normalized.limit > DOCTOR_LIST_MAX_LIMIT
    ) {
      throw createValidationError(
        `limit must be an integer between 1 and ${DOCTOR_LIST_MAX_LIMIT}.`,
        {
          limit: [
            `limit must be an integer between 1 and ${DOCTOR_LIST_MAX_LIMIT}.`,
          ],
        }
      );
    }
    query.limit = normalized.limit;
  }

  return query;
}

/**
 * Validates and serializes search parameters into backend snake_case query parameters
 * for `GET /doctors/search`.
 */
export function serializeDoctorSearchQueryParams(
  params?: PatientDoctorSearchParams
): Record<string, string | number | undefined> {
  const normalized = normalizeDoctorSearchParams(params);
  const feeValidation = validateDoctorFeeRange(
    normalized.minFee,
    normalized.maxFee
  );

  if (!feeValidation.valid) {
    const details: Record<string, string[]> = {};
    if (feeValidation.minFeeError) details.min_fee = [feeValidation.minFeeError];
    if (feeValidation.maxFeeError) details.max_fee = [feeValidation.maxFeeError];
    if (feeValidation.rangeError) details.general = [feeValidation.rangeError];

    throw createValidationError(
      feeValidation.rangeError ||
        feeValidation.minFeeError ||
        feeValidation.maxFeeError ||
        "Invalid fee range.",
      details
    );
  }

  if (normalized.consultationMode !== undefined) {
    const modeValidation = validateConsultationMode(normalized.consultationMode);
    if (!modeValidation.valid) {
      throw createValidationError(
        modeValidation.error || "Invalid consultation mode.",
        {
          consultation_mode: [
            modeValidation.error || "Invalid consultation mode.",
          ],
        }
      );
    }
  }

  if (
    normalized.availableDate !== undefined &&
    !parseIsoDateOnly(normalized.availableDate)
  ) {
    throw createValidationError(
      "Invalid available_date filter (expected YYYY-MM-DD).",
      {
        available_date: [
          "Invalid available_date filter (expected YYYY-MM-DD).",
        ],
      }
    );
  }

  const query: Record<string, string | number | undefined> = {};
  if (normalized.name !== undefined) query.name = normalized.name;
  if (normalized.specialization !== undefined) {
    query.specialization = normalized.specialization;
  }
  if (normalized.minFee !== undefined) query.min_fee = normalized.minFee;
  if (normalized.maxFee !== undefined) query.max_fee = normalized.maxFee;
  if (normalized.consultationMode !== undefined) {
    query.consultation_mode = normalized.consultationMode;
  }
  if (normalized.availableDate !== undefined) {
    query.available_date = normalized.availableDate;
  }

  return query;
}

/**
 * Validates and serializes available-slot query parameters for
 * `GET /doctors/{doctor_id}/available-slots`.
 */
export function serializeAvailableSlotsQueryParams(
  params?: PatientDoctorAvailableSlotsParams
): Record<string, string | undefined> {
  const trimmedDate = params?.slotDate?.trim();
  if (!trimmedDate) {
    return {};
  }

  if (!parseIsoDateOnly(trimmedDate)) {
    throw createValidationError(
      "Invalid slot date filter (expected YYYY-MM-DD).",
      {
        slot_date: ["Invalid slot date filter (expected YYYY-MM-DD)."],
      }
    );
  }

  return { slot_date: trimmedDate };
}

/**
 * Determines whether a slot is in the past (either before today's calendar date,
 * or on today's date with `startTime <= current wall-clock time`).
 * Does not convert timezone-naive backend dates/times through UTC.
 */
export function isDoctorSlotInPast(
  slot: Pick<PatientDoctorAvailableSlot, "date" | "startTime">,
  options: { now?: Date | string; timeZone?: string } = {}
): boolean {
  if (!parseIsoDateOnly(slot.date)) {
    return false;
  }

  const ref = getReferenceDateAndTime(options.now ?? new Date(), options.timeZone);
  if (!ref) {
    return false;
  }

  if (slot.date < ref.date) {
    return true;
  }
  if (slot.date > ref.date) {
    return false;
  }

  const normalizedStart = normalizeClockTime(slot.startTime);
  if (!normalizedStart) {
    return false;
  }

  return normalizedStart <= ref.time;
}

/**
 * Detects whether a slot is on the same calendar day as `now` and its start time
 * has already passed or equals the current wall-clock time.
 */
export function isSameDayPastSlot(
  slot: Pick<PatientDoctorAvailableSlot, "date" | "startTime">,
  options: { now?: Date | string; timeZone?: string } = {}
): boolean {
  if (!parseIsoDateOnly(slot.date)) {
    return false;
  }

  const ref = getReferenceDateAndTime(options.now ?? new Date(), options.timeZone);
  if (!ref || slot.date !== ref.date) {
    return false;
  }

  const normalizedStart = normalizeClockTime(slot.startTime);
  if (!normalizedStart) {
    return false;
  }

  return normalizedStart <= ref.time;
}

function compareSlotsAsc(
  a: PatientDoctorAvailableSlot,
  b: PatientDoctorAvailableSlot
): number {
  const dateCompare = a.date.localeCompare(b.date);
  if (dateCompare !== 0) return dateCompare;

  const aStart = normalizeClockTime(a.startTime) ?? a.startTime;
  const bStart = normalizeClockTime(b.startTime) ?? b.startTime;
  const timeCompare = aStart.localeCompare(bStart);
  if (timeCompare !== 0) return timeCompare;

  return a.id - b.id;
}

/**
 * Groups doctor slots by calendar date (`YYYY-MM-DD`) in ascending chronological order.
 */
export function groupDoctorSlotsByDate(
  slots: readonly PatientDoctorAvailableSlot[],
  options: {
    onlyAvailable?: boolean;
    excludePast?: boolean;
    now?: Date | string;
    timeZone?: string;
  } = {}
): PatientDoctorSlotGroup[] {
  const { onlyAvailable = false, excludePast = false, now, timeZone } = options;

  const filtered = slots.filter((slot) => {
    if (onlyAvailable && slot.status !== "AVAILABLE") {
      return false;
    }
    if (excludePast && isDoctorSlotInPast(slot, { now, timeZone })) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort(compareSlotsAsc);
  const groupsMap = new Map<string, PatientDoctorAvailableSlot[]>();

  for (const slot of sorted) {
    const existing = groupsMap.get(slot.date);
    if (existing) {
      existing.push(slot);
    } else {
      groupsMap.set(slot.date, [slot]);
    }
  }

  return Array.from(groupsMap.entries()).map(([date, groupedSlots]) => ({
    date,
    slots: groupedSlots,
  }));
}

/**
 * Strips public contact fields (`email`, `phone`) from a `PatientDoctorSummary`
 * to produce a privacy-safe `PatientDoctorDirectoryItem`.
 */
export function toDoctorDirectoryItem(
  doctor: PatientDoctorSummary
): PatientDoctorDirectoryItem {
  return {
    id: doctor.id,
    userId: doctor.userId,
    doctorId: doctor.userId,
    fullName: doctor.fullName,
    specialization: doctor.specialization,
    qualification: doctor.qualification,
    experienceYears: doctor.experienceYears,
    consultationFee: doctor.consultationFee,
    profileImage: doctor.profileImage,
    bio: doctor.bio,
    clinicAddress: doctor.clinicAddress,
    consultationModes: doctor.consultationModes,
    verificationStatus: doctor.verificationStatus,
    availableSlots: doctor.availableSlots,
    createdAt: doctor.createdAt,
    updatedAt: doctor.updatedAt,
  };
}
