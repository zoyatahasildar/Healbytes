import {
  normalizeClockTime,
  parseIsoDateOnly,
} from "@/lib/patient-dashboard.helpers";
import {
  validateCancelAppointmentRequest,
  validateRescheduleAppointmentRequest,
} from "@/lib/patient-appointments.helpers";
import { validateCreateAppointmentRequest } from "@/lib/patient-doctors.helpers";
import { ApiClientError } from "@/services/api/client";
import type {
  BackendAppointmentCancelPayload,
  BackendAppointmentCreatePayload,
  BackendAppointmentParticipantDto,
  BackendAppointmentReschedulePayload,
  BackendDoctorProfileSummaryDto,
  BackendDoctorSlotDto,
  BackendPatientAppointmentDto,
  PatientAppointment,
  PatientAppointmentCancelRequest,
  PatientAppointmentCreateRequest,
  PatientAppointmentParticipant,
  PatientAppointmentRescheduleRequest,
  PatientAppointmentStatus,
  PatientConsultationType,
  PatientDoctorAvailableSlot,
  PatientDoctorSlotStatus,
  PatientDoctorSummary,
} from "@/types";

const VALID_CONSULTATION_TYPES: ReadonlySet<PatientConsultationType> = new Set([
  "IN_PERSON",
  "VIRTUAL",
]);

const VALID_APPOINTMENT_STATUSES: ReadonlySet<PatientAppointmentStatus> =
  new Set([
    "PENDING",
    "APPROVED",
    "IN_PROGRESS",
    "REJECTED",
    "RESCHEDULE_REQUESTED",
    "RESCHEDULED",
    "CANCELLED",
    "COMPLETED",
  ]);

const VALID_SLOT_STATUSES: ReadonlySet<PatientDoctorSlotStatus> = new Set([
  "AVAILABLE",
  "REQUESTED",
  "BOOKED",
  "BLOCKED",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === "string";
}

function isNullableNumber(value: unknown): value is number | null | undefined {
  return value === undefined || value === null || isFiniteNumber(value);
}

function invalidResponseError(message: string, code: string): ApiClientError {
  return new ApiClientError(
    {
      message,
      code,
      statusCode: 502,
    },
    502
  );
}

function parseNonNegativeNumber(raw: unknown, label: string): number {
  if (isFiniteNumber(raw) && raw >= 0) {
    return raw;
  }
  if (isNonEmptyString(raw)) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  throw invalidResponseError(
    `Malformed ${label} received from server.`,
    "INVALID_DOCTOR_RESPONSE"
  );
}

export function assertAndMapParticipant(
  raw: unknown
): PatientAppointmentParticipant {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    typeof raw.full_name !== "string" ||
    typeof raw.email !== "string" ||
    typeof raw.phone !== "string"
  ) {
    throw invalidResponseError(
      "Malformed appointment participant payload received from server.",
      "INVALID_APPOINTMENT_RESPONSE"
    );
  }

  const dto = raw as unknown as BackendAppointmentParticipantDto;
  return {
    id: dto.id,
    fullName: dto.full_name,
    email: dto.email,
    phone: dto.phone,
  };
}

export function assertAndMapAppointment(raw: unknown): PatientAppointment {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.patient_id) ||
    !isFiniteNumber(raw.doctor_id) ||
    !isNullableNumber(raw.availability_slot_id) ||
    !isNonEmptyString(raw.appointment_date) ||
    !parseIsoDateOnly(raw.appointment_date) ||
    !isNonEmptyString(raw.start_time) ||
    !normalizeClockTime(raw.start_time) ||
    !isNonEmptyString(raw.end_time) ||
    !normalizeClockTime(raw.end_time) ||
    !VALID_CONSULTATION_TYPES.has(
      raw.consultation_type as PatientConsultationType
    ) ||
    !VALID_APPOINTMENT_STATUSES.has(raw.status as PatientAppointmentStatus) ||
    !isNullableString(raw.reason_for_visit) ||
    !isNullableString(raw.meeting_link) ||
    !isNullableString(raw.rejection_reason) ||
    !isNullableString(raw.reschedule_requested_date) ||
    !isNullableString(raw.reschedule_requested_time) ||
    !isNonEmptyString(raw.created_at) ||
    !isNonEmptyString(raw.updated_at)
  ) {
    throw invalidResponseError(
      "Malformed patient appointment payload received from server.",
      "INVALID_APPOINTMENT_RESPONSE"
    );
  }

  const dto = raw as unknown as BackendPatientAppointmentDto;
  return {
    id: dto.id,
    patientId: dto.patient_id,
    doctorId: dto.doctor_id,
    availabilitySlotId: dto.availability_slot_id ?? null,
    appointmentDate: dto.appointment_date,
    startTime: dto.start_time,
    endTime: dto.end_time,
    consultationType: dto.consultation_type,
    status: dto.status,
    reasonForVisit: dto.reason_for_visit ?? null,
    meetingLink: dto.meeting_link ?? null,
    rejectionReason: dto.rejection_reason ?? null,
    rescheduleRequestedDate: dto.reschedule_requested_date ?? null,
    rescheduleRequestedTime: dto.reschedule_requested_time ?? null,
    patient:
      dto.patient !== undefined && dto.patient !== null
        ? assertAndMapParticipant(dto.patient)
        : null,
    doctor:
      dto.doctor !== undefined && dto.doctor !== null
        ? assertAndMapParticipant(dto.doctor)
        : null,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

export function assertAppointmentsArray(raw: unknown): PatientAppointment[] {
  if (!Array.isArray(raw)) {
    throw invalidResponseError(
      "Expected an array response for patient appointments.",
      "INVALID_APPOINTMENT_RESPONSE"
    );
  }
  return raw.map(assertAndMapAppointment);
}

export function assertAndMapAvailableSlot(
  raw: unknown,
  fallbackDoctorId?: number
): PatientDoctorAvailableSlot {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isNullableNumber(raw.doctor_id) ||
    !isNonEmptyString(raw.date) ||
    !parseIsoDateOnly(raw.date) ||
    !isNonEmptyString(raw.start_time) ||
    !normalizeClockTime(raw.start_time) ||
    !isNonEmptyString(raw.end_time) ||
    !normalizeClockTime(raw.end_time) ||
    !isFiniteNumber(raw.slot_duration) ||
    raw.slot_duration <= 0 ||
    !VALID_SLOT_STATUSES.has(raw.status as PatientDoctorSlotStatus) ||
    !isNullableString(raw.created_at)
  ) {
    throw invalidResponseError(
      "Malformed doctor availability slot payload received from server.",
      "INVALID_SLOT_RESPONSE"
    );
  }

  const dto = raw as unknown as BackendDoctorSlotDto;
  return {
    id: dto.id,
    doctorId: dto.doctor_id ?? fallbackDoctorId ?? null,
    date: dto.date,
    startTime: dto.start_time,
    endTime: dto.end_time,
    slotDuration: dto.slot_duration,
    status: dto.status as PatientDoctorSlotStatus,
    createdAt: dto.created_at ?? null,
  };
}

export function assertAvailableSlotsArray(
  raw: unknown,
  fallbackDoctorId?: number
): PatientDoctorAvailableSlot[] {
  if (!Array.isArray(raw)) {
    throw invalidResponseError(
      "Expected an array response for doctor available slots.",
      "INVALID_SLOT_RESPONSE"
    );
  }
  return raw.map((item) => assertAndMapAvailableSlot(item, fallbackDoctorId));
}

export function assertAndMapDoctorSummary(raw: unknown): PatientDoctorSummary {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.user_id) ||
    !isNonEmptyString(raw.full_name) ||
    !isNonEmptyString(raw.email) ||
    typeof raw.phone !== "string" ||
    !isNonEmptyString(raw.specialization) ||
    !isNonEmptyString(raw.qualification) ||
    !isFiniteNumber(raw.experience_years) ||
    raw.experience_years < 0 ||
    !isNullableString(raw.profile_image) ||
    !isNullableString(raw.bio) ||
    !isNullableString(raw.clinic_address) ||
    !Array.isArray(raw.consultation_modes) ||
    !isNonEmptyString(raw.verification_status) ||
    !isNonEmptyString(raw.created_at) ||
    !isNonEmptyString(raw.updated_at)
  ) {
    throw invalidResponseError(
      "Malformed doctor profile summary received from server.",
      "INVALID_DOCTOR_RESPONSE"
    );
  }

  const modes: PatientConsultationType[] = [];
  for (const mode of raw.consultation_modes) {
    if (
      typeof mode !== "string" ||
      !VALID_CONSULTATION_TYPES.has(mode as PatientConsultationType)
    ) {
      throw invalidResponseError(
        "Malformed doctor consultation modes received from server.",
        "INVALID_DOCTOR_RESPONSE"
      );
    }
    modes.push(mode as PatientConsultationType);
  }

  const dto = raw as unknown as BackendDoctorProfileSummaryDto;
  const availableSlots =
    dto.available_slots !== undefined
      ? assertAvailableSlotsArray(dto.available_slots, dto.user_id)
      : [];

  return {
    id: dto.id,
    userId: dto.user_id,
    fullName: dto.full_name,
    email: dto.email,
    phone: dto.phone,
    specialization: dto.specialization,
    qualification: dto.qualification,
    experienceYears: dto.experience_years,
    consultationFee: parseNonNegativeNumber(
      dto.consultation_fee,
      "consultation_fee"
    ),
    profileImage: dto.profile_image ?? null,
    bio: dto.bio ?? null,
    clinicAddress: dto.clinic_address ?? null,
    consultationModes: modes,
    verificationStatus: dto.verification_status,
    availableSlots,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

export function assertDoctorSummariesArray(
  raw: unknown
): PatientDoctorSummary[] {
  if (!Array.isArray(raw)) {
    throw invalidResponseError(
      "Expected an array response for doctor profiles.",
      "INVALID_DOCTOR_RESPONSE"
    );
  }
  return raw.map(assertAndMapDoctorSummary);
}

export function buildBackendCreateAppointmentPayload(
  payload: PatientAppointmentCreateRequest
): BackendAppointmentCreatePayload {
  const validation = validateCreateAppointmentRequest(payload);
  if (!validation.valid) {
    const details: Record<string, string[]> = {};
    if (validation.doctorIdError) details.doctor_id = [validation.doctorIdError];
    if (validation.availabilitySlotIdError) {
      details.availability_slot_id = [validation.availabilitySlotIdError];
    }
    if (validation.consultationTypeError) {
      details.consultation_type = [validation.consultationTypeError];
    }
    if (validation.reasonForVisitError) {
      details.reason_for_visit = [validation.reasonForVisitError];
    }

    const firstMessage =
      validation.doctorIdError ||
      validation.availabilitySlotIdError ||
      validation.consultationTypeError ||
      validation.reasonForVisitError ||
      "Invalid appointment booking request.";

    throw new ApiClientError(
      {
        message: firstMessage,
        code: "VALIDATION_ERROR",
        statusCode: 422,
        details,
      },
      422
    );
  }

  const wire: BackendAppointmentCreatePayload = {
    doctor_id: payload.doctorId,
    availability_slot_id: payload.availabilitySlotId,
    consultation_type: payload.consultationType,
  };

  const trimmedReason = payload.reasonForVisit?.trim();
  if (trimmedReason) {
    wire.reason_for_visit = trimmedReason;
  }

  return wire;
}

export function buildBackendCancelPayload(
  payload?: PatientAppointmentCancelRequest
): BackendAppointmentCancelPayload {
  const validation = validateCancelAppointmentRequest(payload);
  if (!validation.valid) {
    throw new ApiClientError(
      {
        message: validation.reasonError || "Invalid cancellation request.",
        code: "VALIDATION_ERROR",
        statusCode: 422,
        details: validation.reasonError
          ? { reason: [validation.reasonError] }
          : undefined,
      },
      422
    );
  }

  const trimmedReason = payload?.reason?.trim();
  return trimmedReason ? { reason: trimmedReason } : {};
}

export function buildBackendReschedulePayload(
  payload: PatientAppointmentRescheduleRequest,
  options: { now?: Date | string; timeZone?: string } = {}
): BackendAppointmentReschedulePayload {
  const validation = validateRescheduleAppointmentRequest(payload, options);
  if (!validation.valid) {
    const details: Record<string, string[]> = {};
    if (validation.slotError) details.new_slot_id = [validation.slotError];
    if (validation.dateError) {
      details.reschedule_requested_date = [validation.dateError];
    }
    if (validation.timeError) {
      details.reschedule_requested_time = [validation.timeError];
    }
    if (validation.reasonError) details.reason = [validation.reasonError];
    if (validation.formError) details.general = [validation.formError];

    const firstMessage =
      validation.formError ||
      validation.slotError ||
      validation.dateError ||
      validation.timeError ||
      validation.reasonError ||
      "Invalid reschedule request.";

    throw new ApiClientError(
      {
        message: firstMessage,
        code: "VALIDATION_ERROR",
        statusCode: 422,
        details,
      },
      422
    );
  }

  const wire: BackendAppointmentReschedulePayload = {};
  if (payload.newSlotId !== undefined) {
    wire.new_slot_id = payload.newSlotId;
  } else {
    wire.reschedule_requested_date = payload.rescheduleRequestedDate!.trim();
    wire.reschedule_requested_time = normalizeClockTime(
      payload.rescheduleRequestedTime!.trim()
    )!;
  }

  const trimmedReason = payload.reason?.trim();
  if (trimmedReason) {
    wire.reason = trimmedReason;
  }

  return wire;
}
