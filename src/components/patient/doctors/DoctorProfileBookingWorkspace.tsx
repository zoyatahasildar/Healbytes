"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  LayoutDashboard,
  LogIn,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  Video,
  XCircle,
} from "lucide-react";
import { LandingFooter, LandingNavbar } from "@/components/landing";
import {
  Alert,
  Avatar,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardContent,
  Checkbox,
  Textarea,
} from "@/components/ui";
import { PATIENT_ROUTES, resolveSafePatientRedirect } from "@/constants";
import { useToast } from "@/context";
import { AuthContext } from "@/context/AuthContext";
import { usePatientAuth } from "@/hooks";
import {
  formatClockTime,
  formatDateOnlyConsistent,
  normalizeClockTime,
  parseIsoDateOnly,
} from "@/lib/patient-dashboard.helpers";
import {
  groupDoctorSlotsByDate,
  isDoctorSlotInPast,
  isPositiveIntegerId,
  isSupportedConsultationMode,
  PATIENT_BOOKING_REASON_MAX_LENGTH,
  toDoctorDirectoryItem,
  validateBookingReason,
  validateConsultationMode,
} from "@/lib/patient-doctors.helpers";
import {
  ApiClientError,
  PATIENT_SESSION_STORAGE_KEY,
  patientAppointmentsService,
  patientDoctorsService,
} from "@/services";
import { isUnauthorizedError } from "@/services/patient-auth/patient-auth-retry";
import type { PatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.adapter";
import type { PatientDoctorsAdapter } from "@/services/patient-doctors/patient-doctors.service";
import type {
  HealBytesUserRole,
  PatientAppointment,
  PatientAppointmentCreateRequest,
  PatientConsultationType,
  PatientDoctorAvailableSlot,
  PatientDoctorDirectoryItem,
  PatientDoctorSlotStatus,
  PatientDoctorSummary,
} from "@/types";

const VALID_SLOT_STATUSES: ReadonlySet<PatientDoctorSlotStatus> = new Set([
  "AVAILABLE",
  "REQUESTED",
  "BOOKED",
  "BLOCKED",
]);

export interface OrderedDoctorSlotEntry {
  slot: PatientDoctorAvailableSlot;
  isPast: boolean;
  isUnavailable: boolean;
  isSelectable: boolean;
}

export interface DoctorBookingFormValidationResult {
  valid: boolean;
  modeError?: string;
  dateError?: string;
  slotError?: string;
  reasonError?: string;
  formError?: string;
}

export interface BookingErrorOutcome {
  statusCode: number | null;
  title: string;
  message: string;
  shouldRefreshAvailability: boolean;
  shouldClearSelectedSlot: boolean;
  shouldRedirectToLogin: boolean;
  fieldErrors: Partial<
    Record<"consultationType" | "slot" | "reasonForVisit", string>
  >;
}

export interface SubmitDoctorBookingParams {
  doctor: PatientDoctorDirectoryItem;
  slot: PatientDoctorAvailableSlot;
  consultationType: PatientConsultationType;
  reasonForVisit?: string;
  auth: {
    isAuthenticated: boolean;
    isLoading: boolean;
    role?: HealBytesUserRole | null;
    isActive?: boolean;
    hasProfile: boolean;
    accessToken?: string | null;
    refreshAccessToken?: () => Promise<string | null>;
  };
  appointmentsService?: PatientAppointmentsAdapter;
  signal?: AbortSignal;
}

export type SubmitDoctorBookingResult =
  | {
      status: "success";
      appointment: PatientAppointment;
    }
  | {
      status: "unauthenticated";
      redirectUrl: string;
    };

export interface DoctorProfileBookingWorkspaceProps {
  doctorIdParam: string | number;
  initialDoctor?: PatientDoctorSummary | PatientDoctorDirectoryItem | null;
  initialSlots?: PatientDoctorAvailableSlot[];
  initialSelectedDate?: string;
  initialSelectedSlotId?: number | null;
  initialSelectedMode?: PatientConsultationType | null;
  initialReasonForVisit?: string;
  initialIsReviewStep?: boolean;
  initialBookingSuccess?: PatientAppointment | null;
  initialBookingError?: BookingErrorOutcome | null;
  initialProfileError?: string | null;
  initialAvailabilityError?: string | null;
  initialNotFound?: boolean;
  initialIsLoadingProfile?: boolean;
  initialIsLoadingAvailability?: boolean;
  referenceNow?: string | Date;
  service?: PatientDoctorsAdapter;
  appointmentsService?: PatientAppointmentsAdapter;
  onNavigateToLogin?: (url: string) => void;
}

/**
 * Parses and validates a route `doctorId` parameter as a positive integer (`user_id`).
 */
export function parseDoctorIdParam(
  raw: string | number | undefined | null
): number | null {
  if (typeof raw === "number") {
    return isPositiveIntegerId(raw) ? raw : null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return isPositiveIntegerId(parsed) ? parsed : null;
}

/**
 * Sanitizes a raw slot payload, dropping malformed records.
 */
export function sanitizeAvailableSlots(
  raw: unknown
): PatientDoctorAvailableSlot[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const sanitized: PatientDoctorAvailableSlot[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const candidate = entry as Partial<PatientDoctorAvailableSlot>;
    if (!isPositiveIntegerId(candidate.id)) {
      continue;
    }
    if (typeof candidate.date !== "string" || !parseIsoDateOnly(candidate.date)) {
      continue;
    }
    if (
      typeof candidate.startTime !== "string" ||
      !normalizeClockTime(candidate.startTime)
    ) {
      continue;
    }
    if (
      typeof candidate.endTime !== "string" ||
      !normalizeClockTime(candidate.endTime)
    ) {
      continue;
    }

    const statusUpper =
      typeof candidate.status === "string"
        ? candidate.status.trim().toUpperCase()
        : "";
    const status: PatientDoctorSlotStatus = VALID_SLOT_STATUSES.has(
      statusUpper as PatientDoctorSlotStatus
    )
      ? (statusUpper as PatientDoctorSlotStatus)
      : "BLOCKED";

    sanitized.push({
      id: candidate.id,
      doctorId: isPositiveIntegerId(candidate.doctorId)
        ? candidate.doctorId
        : null,
      date: candidate.date.trim(),
      startTime: candidate.startTime.trim(),
      endTime: candidate.endTime.trim(),
      slotDuration:
        typeof candidate.slotDuration === "number" &&
        Number.isFinite(candidate.slotDuration) &&
        candidate.slotDuration > 0
          ? candidate.slotDuration
          : 30,
      status,
      createdAt:
        typeof candidate.createdAt === "string" ? candidate.createdAt : null,
    });
  }

  return sanitized;
}

/**
 * Sanitizes a doctor profile payload and strips `email` / `phone` contact fields.
 */
export function sanitizeDoctorProfile(
  raw: unknown
): PatientDoctorDirectoryItem | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const candidate = raw as Partial<PatientDoctorSummary>;
  if (!isPositiveIntegerId(candidate.userId)) {
    return null;
  }
  if (
    typeof candidate.fullName !== "string" ||
    candidate.fullName.trim().length === 0
  ) {
    return null;
  }
  if (typeof candidate.specialization !== "string") {
    return null;
  }

  const safeModes = Array.isArray(candidate.consultationModes)
    ? candidate.consultationModes.filter((mode) =>
        isSupportedConsultationMode(mode)
      )
    : [];

  const normalizedSummary: PatientDoctorSummary = {
    id: isPositiveIntegerId(candidate.id) ? candidate.id : candidate.userId,
    userId: candidate.userId,
    fullName: candidate.fullName.trim(),
    email: "",
    phone: "",
    specialization: candidate.specialization.trim() || "General Practice",
    qualification:
      typeof candidate.qualification === "string"
        ? candidate.qualification.trim()
        : "",
    experienceYears:
      typeof candidate.experienceYears === "number" &&
      Number.isFinite(candidate.experienceYears) &&
      candidate.experienceYears >= 0
        ? candidate.experienceYears
        : -1,
    consultationFee:
      typeof candidate.consultationFee === "number" &&
      Number.isFinite(candidate.consultationFee) &&
      candidate.consultationFee >= 0
        ? candidate.consultationFee
        : -1,
    profileImage:
      typeof candidate.profileImage === "string" &&
      candidate.profileImage.trim().length > 0
        ? candidate.profileImage.trim()
        : null,
    bio:
      typeof candidate.bio === "string" && candidate.bio.trim().length > 0
        ? candidate.bio.trim()
        : null,
    clinicAddress:
      typeof candidate.clinicAddress === "string" &&
      candidate.clinicAddress.trim().length > 0
        ? candidate.clinicAddress.trim()
        : null,
    consultationModes: safeModes,
    verificationStatus:
      typeof candidate.verificationStatus === "string" &&
      candidate.verificationStatus.trim().length > 0
        ? candidate.verificationStatus.trim()
        : "UNKNOWN",
    availableSlots: sanitizeAvailableSlots(candidate.availableSlots),
    createdAt:
      typeof candidate.createdAt === "string" ? candidate.createdAt : "",
    updatedAt:
      typeof candidate.updatedAt === "string" ? candidate.updatedAt : "",
  };

  return toDoctorDirectoryItem(normalizedSummary);
}

/**
 * Extracts ascending `YYYY-MM-DD` dates that have at least one non-past available slot.
 */
export function extractAvailableDates(
  slots: readonly PatientDoctorAvailableSlot[],
  referenceNow?: string | Date
): string[] {
  const grouped = groupDoctorSlotsByDate(slots, {
    onlyAvailable: true,
    excludePast: true,
    now: referenceNow,
  });
  return grouped.map((group) => group.date);
}

/**
 * Orders slots for a given date chronologically and classifies each as selectable,
 * past (same-day or earlier), or unavailable (`status !== "AVAILABLE"`).
 */
export function partitionSlotsForDate(
  slots: readonly PatientDoctorAvailableSlot[],
  date: string,
  referenceNow?: string | Date
): {
  orderedSlots: OrderedDoctorSlotEntry[];
  selectableSlots: PatientDoctorAvailableSlot[];
  unavailableSlots: PatientDoctorAvailableSlot[];
} {
  const dateSlots = slots.filter((slot) => slot.date === date);
  const grouped = groupDoctorSlotsByDate(dateSlots, {
    onlyAvailable: false,
    excludePast: false,
  });
  const sorted = grouped[0]?.slots ?? [];

  const orderedSlots: OrderedDoctorSlotEntry[] = [];
  const selectableSlots: PatientDoctorAvailableSlot[] = [];
  const unavailableSlots: PatientDoctorAvailableSlot[] = [];

  for (const slot of sorted) {
    const isPast = isDoctorSlotInPast(slot, { now: referenceNow });
    const isUnavailable = slot.status !== "AVAILABLE";
    const isSelectable = !isPast && !isUnavailable;

    orderedSlots.push({
      slot,
      isPast,
      isUnavailable,
      isSelectable,
    });

    if (isSelectable) {
      selectableSlots.push(slot);
    } else {
      unavailableSlots.push(slot);
    }
  }

  return { orderedSlots, selectableSlots, unavailableSlots };
}

/**
 * Clears any selected slot ID that is no longer present or no longer selectable
 * after a date's slots are refreshed.
 */
export function reconcileSelectedSlotId(
  selectedSlotId: number | null,
  slots: readonly PatientDoctorAvailableSlot[],
  date: string,
  referenceNow?: string | Date
): number | null {
  if (selectedSlotId === null) {
    return null;
  }
  const { selectableSlots } = partitionSlotsForDate(slots, date, referenceNow);
  const stillAvailable = selectableSlots.some(
    (slot) => slot.id === selectedSlotId
  );
  return stillAvailable ? selectedSlotId : null;
}

/**
 * Builds the safe login redirect URL preserving the selected doctor profile route.
 */
export function buildDoctorBookingLoginRedirectUrl(doctorId: number): string {
  const safeDoctorPath = resolveSafePatientRedirect(`/doctors/${doctorId}`);
  return `${PATIENT_ROUTES.login}?redirect=${encodeURIComponent(safeDoctorPath)}`;
}

/**
 * Validates the patient appointment booking form before review or submission.
 */
export function validateDoctorBookingForm(input: {
  doctor: PatientDoctorDirectoryItem | null;
  selectedMode: PatientConsultationType | null;
  selectedDate: string | null;
  selectedSlot: PatientDoctorAvailableSlot | null;
  reasonForVisit: string;
  referenceNow?: string | Date;
}): DoctorBookingFormValidationResult {
  const result: DoctorBookingFormValidationResult = { valid: true };

  if (!input.doctor || !isPositiveIntegerId(input.doctor.userId)) {
    result.formError = "Doctor profile is unavailable for booking.";
  }

  if (!input.selectedMode) {
    result.modeError = "Please select a consultation mode.";
  } else if (input.doctor) {
    const modeCheck = validateConsultationMode(
      input.selectedMode,
      input.doctor.consultationModes
    );
    if (!modeCheck.valid) {
      result.modeError =
        modeCheck.error || "Selected consultation mode is not supported.";
    }
  }

  if (!input.selectedDate || !parseIsoDateOnly(input.selectedDate)) {
    result.dateError = "Please select an available date.";
  }

  if (!input.selectedSlot) {
    result.slotError = "Please select an available time slot.";
  } else if (
    input.selectedDate &&
    input.selectedSlot.date !== input.selectedDate
  ) {
    result.slotError = "Selected time slot does not match the chosen date.";
  } else if (input.selectedSlot.status !== "AVAILABLE") {
    result.slotError = "Selected time slot is no longer available.";
  } else if (
    isDoctorSlotInPast(input.selectedSlot, { now: input.referenceNow })
  ) {
    result.slotError = "Selected time slot is in the past.";
  }

  const reasonCheck = validateBookingReason(input.reasonForVisit);
  if (!reasonCheck.valid) {
    result.reasonError = reasonCheck.error;
  }

  if (
    result.formError ||
    result.modeError ||
    result.dateError ||
    result.slotError ||
    result.reasonError
  ) {
    result.valid = false;
  }

  return result;
}

/**
 * Maps backend booking submission errors into structured UI outcomes.
 */
export function classifyBookingSubmissionError(
  error: unknown
): BookingErrorOutcome {
  if (error instanceof ApiClientError) {
    const status = error.statusCode;

    if (status === 400) {
      return {
        statusCode: 400,
        title: "Unable to complete booking",
        message:
          error.message ||
          "The appointment request could not be completed due to a scheduling rule.",
        shouldRefreshAvailability: true,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      };
    }

    if (status === 401) {
      return {
        statusCode: 401,
        title: "Session expired",
        message:
          "Your patient session has expired. Please sign in again to submit your appointment request.",
        shouldRefreshAvailability: false,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: true,
        fieldErrors: {},
      };
    }

    if (status === 403) {
      return {
        statusCode: 403,
        title: "Patient authorization required",
        message:
          error.message ||
          "Only authenticated patient accounts can submit appointment requests.",
        shouldRefreshAvailability: false,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      };
    }

    if (status === 404) {
      return {
        statusCode: 404,
        title: "Doctor or slot not found",
        message:
          error.message ||
          "The selected doctor or availability slot could not be found.",
        shouldRefreshAvailability: true,
        shouldClearSelectedSlot: true,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      };
    }

    if (status === 409) {
      return {
        statusCode: 409,
        title: "Slot no longer available",
        message:
          error.message ||
          "This time slot is no longer available. Availability has been refreshed—please choose another open slot.",
        shouldRefreshAvailability: true,
        shouldClearSelectedSlot: true,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      };
    }

    if (status === 422) {
      const fieldErrors: BookingErrorOutcome["fieldErrors"] = {};
      if (error.details) {
        for (const [rawKey, messages] of Object.entries(error.details)) {
          if (!Array.isArray(messages) || messages.length === 0) continue;
          const key = rawKey.replace(/^body\./, "");
          if (key === "consultation_type") {
            fieldErrors.consultationType = messages[0];
          } else if (key === "availability_slot_id") {
            fieldErrors.slot = messages[0];
          } else if (key === "reason_for_visit") {
            fieldErrors.reasonForVisit = messages[0];
          }
        }
      }

      return {
        statusCode: 422,
        title: "Please check your booking details",
        message:
          error.message ||
          "Some booking details are invalid. Please review and try again.",
        shouldRefreshAvailability: false,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: false,
        fieldErrors,
      };
    }

    if (status === 502) {
      return {
        statusCode: 502,
        title: "Unexpected server response",
        message:
          "We received an unexpected response while processing your booking. Please check your appointments or try again.",
        shouldRefreshAvailability: false,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      };
    }

    return {
      statusCode: status ?? null,
      title: "Booking request failed",
      message:
        error.message ||
        "Unable to submit your appointment request right now. Please try again.",
      shouldRefreshAvailability: false,
      shouldClearSelectedSlot: false,
      shouldRedirectToLogin: false,
      fieldErrors: {},
    };
  }

  return {
    statusCode: null,
    title: "Booking request failed",
    message:
      error instanceof Error && error.message.trim()
        ? error.message
        : "Unable to submit your appointment request right now. Please try again.",
    shouldRefreshAvailability: false,
    shouldClearSelectedSlot: false,
    shouldRedirectToLogin: false,
    fieldErrors: {},
  };
}

/**
 * Revalidates patient auth/role and submits an appointment booking request using
 * `doctor.userId` (never `DoctorProfile.id`) via `patientAppointmentsService`.
 */
export async function submitDoctorBookingRequest(
  params: SubmitDoctorBookingParams
): Promise<SubmitDoctorBookingResult> {
  const { doctor, slot, consultationType, reasonForVisit, auth, signal } =
    params;
  const activeAppointmentsService =
    params.appointmentsService ?? patientAppointmentsService;

  if (auth.isLoading) {
    throw new ApiClientError(
      {
        message: "Verifying your patient session. Please wait a moment.",
        code: "AUTH_LOADING",
        statusCode: 401,
      },
      401
    );
  }

  if (auth.role && auth.role !== "PATIENT") {
    throw new ApiClientError(
      {
        message: "Only authenticated patient accounts can book appointments.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  if (
    !auth.isAuthenticated ||
    !auth.hasProfile ||
    !auth.accessToken ||
    auth.isActive === false
  ) {
    return {
      status: "unauthenticated",
      redirectUrl: buildDoctorBookingLoginRedirectUrl(doctor.userId),
    };
  }

  const payload: PatientAppointmentCreateRequest = {
    doctorId: doctor.userId,
    availabilitySlotId: slot.id,
    consultationType,
    reasonForVisit: reasonForVisit?.trim() ? reasonForVisit.trim() : undefined,
  };

  const response = await activeAppointmentsService.createAppointment(payload, {
    token: auth.accessToken,
    role: auth.role ?? "PATIENT",
    refreshAccessToken: auth.refreshAccessToken,
    signal,
  });

  if (
    !response.success ||
    !response.data ||
    !isPositiveIntegerId(response.data.id)
  ) {
    throw new ApiClientError(
      {
        message: "Received malformed appointment confirmation from server.",
        code: "INVALID_APPOINTMENT_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  return {
    status: "success",
    appointment: response.data,
  };
}

function readStoredPatientAccessToken(): string | null {
  if (typeof window === "undefined") return null;

  const tryRead = (storage: Storage): string | null => {
    try {
      const raw = storage.getItem(PATIENT_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed === "object" &&
        typeof (parsed as { accessToken?: unknown }).accessToken === "string"
      ) {
        const token = (parsed as { accessToken: string }).accessToken.trim();
        return token.length > 0 ? token : null;
      }
      return null;
    } catch {
      return null;
    }
  };

  return (
    tryRead(window.localStorage) ?? tryRead(window.sessionStorage) ?? null
  );
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  if (error instanceof ApiClientError && error.code === "ABORTED") {
    return true;
  }
  return error instanceof Error && error.name === "AbortError";
}

function isNotFoundError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.statusCode === 404 || error.code === "NOT_FOUND";
  }
  return false;
}

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return "Unable to load data right now. Please try again.";
}

/**
 * Fetches and sanitizes a doctor profile by `user_id`.
 */
export async function fetchDoctorProfileById(
  doctorId: number,
  options: {
    signal?: AbortSignal;
    service?: PatientDoctorsAdapter;
  } = {}
): Promise<{ doctor: PatientDoctorDirectoryItem | null; notFound: boolean }> {
  const activeService = options.service ?? patientDoctorsService;

  try {
    const response = await activeService.getDoctorById(doctorId, {
      signal: options.signal,
    });

    if (!response.success || !response.data) {
      throw new ApiClientError(
        {
          message: "Received malformed doctor profile response.",
          code: "INVALID_RESPONSE",
          statusCode: 502,
        },
        502
      );
    }

    const sanitized = sanitizeDoctorProfile(response.data);
    if (!sanitized) {
      throw new ApiClientError(
        {
          message: "Received malformed doctor profile payload.",
          code: "INVALID_RESPONSE",
          statusCode: 502,
        },
        502
      );
    }

    return { doctor: sanitized, notFound: false };
  } catch (err) {
    if (isNotFoundError(err)) {
      return { doctor: null, notFound: true };
    }
    throw err;
  }
}

/**
 * Fetches and sanitizes available slots for a doctor, optionally filtered by `slotDate`.
 */
export async function fetchDoctorSlotsForDate(
  doctorId: number,
  slotDate?: string,
  options: {
    signal?: AbortSignal;
    service?: PatientDoctorsAdapter;
  } = {}
): Promise<PatientDoctorAvailableSlot[]> {
  const activeService = options.service ?? patientDoctorsService;
  const response = await activeService.getDoctorAvailableSlots(
    doctorId,
    slotDate ? { slotDate } : undefined,
    { signal: options.signal }
  );

  if (!response.success || !Array.isArray(response.data)) {
    throw new ApiClientError(
      {
        message: "Received malformed availability response.",
        code: "INVALID_RESPONSE",
        statusCode: 502,
      },
      502
    );
  }

  return sanitizeAvailableSlots(response.data);
}

function getVerificationBadgeConfig(status: string): {
  label: string;
  variant: BadgeVariant;
  icon: typeof CheckCircle2;
  description: string;
} {
  const normalized = status.trim().toUpperCase();
  switch (normalized) {
    case "VERIFIED":
      return {
        label: "Verified",
        variant: "success",
        icon: CheckCircle2,
        description: "Credentials verified by HealBytes.",
      };
    case "PENDING":
      return {
        label: "Pending Verification",
        variant: "warning",
        icon: ShieldAlert,
        description: "Verification is currently under review.",
      };
    case "REJECTED":
      return {
        label: "Not Verified",
        variant: "danger",
        icon: XCircle,
        description: "Doctor credentials are not verified.",
      };
    default:
      return {
        label: status.trim() || "Unknown Status",
        variant: "neutral",
        icon: ShieldAlert,
        description: "Verification status unavailable.",
      };
  }
}

function formatConsultationModeLabel(mode: PatientConsultationType): string {
  return mode === "IN_PERSON" ? "In-Person" : "Virtual";
}

function formatConsultationModeDescription(
  mode: PatientConsultationType
): string {
  return mode === "IN_PERSON"
    ? "Visit the doctor at the clinic location."
    : "Connect remotely via online video consultation.";
}

function ProfileLoadingSkeleton() {
  return (
    <div
      className="space-y-6"
      aria-busy="true"
      aria-label="Loading doctor profile"
    >
      <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardContent className="space-y-5 p-6">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 animate-pulse rounded-full bg-slate-200" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-6 w-56 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                  <div className="h-3.5 w-48 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              </div>
              <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
            </CardContent>
          </Card>
        </div>
        <div className="lg:col-span-5">
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
              <div className="flex gap-2">
                <div className="h-10 w-28 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-10 w-28 animate-pulse rounded-lg bg-slate-100" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function DoctorNotFoundState({ isInvalidId }: { isInvalidId: boolean }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Stethoscope className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">
          {isInvalidId ? "Invalid Doctor Profile Link" : "Doctor Not Found"}
        </h1>
        <p className="mt-1.5 max-w-md text-sm text-slate-600">
          {isInvalidId
            ? "The requested doctor identifier is not valid. Please choose a doctor from the directory."
            : "We could not find a doctor profile matching this ID. They may no longer be listed in the directory."}
        </p>
        <Link
          href={PATIENT_ROUTES.doctors}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Doctors
        </Link>
      </CardContent>
    </Card>
  );
}

export function DoctorProfileBookingWorkspace({
  doctorIdParam,
  initialDoctor,
  initialSlots,
  initialSelectedDate,
  initialSelectedSlotId = null,
  initialSelectedMode,
  initialReasonForVisit = "",
  initialIsReviewStep = false,
  initialBookingSuccess = null,
  initialBookingError = null,
  initialProfileError = null,
  initialAvailabilityError = null,
  initialNotFound = false,
  initialIsLoadingProfile,
  initialIsLoadingAvailability = false,
  referenceNow,
  service,
  appointmentsService,
  onNavigateToLogin,
}: DoctorProfileBookingWorkspaceProps) {
  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    user,
    profile,
    accessToken,
    refreshProfile,
    logout,
  } = usePatientAuth();
  const { showToast } = useToast();
  const doctorAuth = React.useContext(AuthContext);

  const isPatientSession = Boolean(
    !isAuthLoading &&
      isAuthenticated &&
      user?.role === "PATIENT" &&
      user?.isActive !== false &&
      profile
  );

  const isNonPatientSignedIn = Boolean(
    !isPatientSession &&
      (doctorAuth?.isAuthenticated ||
        (!isAuthLoading && user && user.role !== "PATIENT"))
  );

  const parsedDoctorId = React.useMemo(
    () => parseDoctorIdParam(doctorIdParam),
    [doctorIdParam]
  );

  const sanitizedInitialDoctor = React.useMemo(
    () => (initialDoctor ? sanitizeDoctorProfile(initialDoctor) : null),
    [initialDoctor]
  );

  const sanitizedInitialSlots = React.useMemo(
    () =>
      initialSlots
        ? sanitizeAvailableSlots(initialSlots)
        : sanitizedInitialDoctor?.availableSlots ?? [],
    [initialSlots, sanitizedInitialDoctor]
  );

  const initialDates = React.useMemo(
    () => extractAvailableDates(sanitizedInitialSlots, referenceNow),
    [sanitizedInitialSlots, referenceNow]
  );

  const [doctor, setDoctor] = React.useState<PatientDoctorDirectoryItem | null>(
    sanitizedInitialDoctor
  );
  const [isLoadingProfile, setIsLoadingProfile] = React.useState<boolean>(() => {
    if (initialIsLoadingProfile !== undefined) return initialIsLoadingProfile;
    if (parsedDoctorId === null) return false;
    if (sanitizedInitialDoctor || initialProfileError || initialNotFound) {
      return false;
    }
    return true;
  });
  const [profileError, setProfileError] = React.useState<string | null>(
    initialProfileError
  );
  const [isNotFound, setIsNotFound] = React.useState<boolean>(
    initialNotFound || parsedDoctorId === null
  );

  const [availableDates, setAvailableDates] =
    React.useState<string[]>(initialDates);
  const [selectedDate, setSelectedDate] = React.useState<string | null>(() => {
    if (initialSelectedDate && parseIsoDateOnly(initialSelectedDate)) {
      return initialSelectedDate;
    }
    return initialDates[0] ?? null;
  });
  const [dateSlots, setDateSlots] = React.useState<PatientDoctorAvailableSlot[]>(
    () => {
      const targetDate =
        initialSelectedDate && parseIsoDateOnly(initialSelectedDate)
          ? initialSelectedDate
          : initialDates[0] ?? null;
      if (!targetDate) return [];
      return sanitizedInitialSlots.filter((slot) => slot.date === targetDate);
    }
  );
  const [isLoadingAvailability, setIsLoadingAvailability] =
    React.useState<boolean>(initialIsLoadingAvailability);
  const [availabilityError, setAvailabilityError] = React.useState<
    string | null
  >(initialAvailabilityError);

  const [selectedSlotId, setSelectedSlotId] = React.useState<number | null>(
    initialSelectedSlotId
  );
  const [selectedMode, setSelectedMode] =
    React.useState<PatientConsultationType | null>(() => {
      if (
        initialSelectedMode &&
        sanitizedInitialDoctor?.consultationModes.includes(initialSelectedMode)
      ) {
        return initialSelectedMode;
      }
      return null;
    });
  const [reasonForVisit, setReasonForVisit] = React.useState<string>(
    initialReasonForVisit
  );
  const [bookingValidationErrors, setBookingValidationErrors] =
    React.useState<DoctorBookingFormValidationResult | null>(null);
  const [isReviewStep, setIsReviewStep] =
    React.useState<boolean>(initialIsReviewStep);
  const [isConfirmed, setIsConfirmed] = React.useState<boolean>(false);
  const [isSubmittingBooking, setIsSubmittingBooking] =
    React.useState<boolean>(false);
  const [bookingSuccess, setBookingSuccess] =
    React.useState<PatientAppointment | null>(initialBookingSuccess);
  const [bookingError, setBookingError] =
    React.useState<BookingErrorOutcome | null>(initialBookingError);
  const [imageLoadFailed, setImageLoadFailed] = React.useState(false);

  const profileAbortRef = React.useRef<AbortController | null>(null);
  const profileRequestIdRef = React.useRef(0);
  const availabilityAbortRef = React.useRef<AbortController | null>(null);
  const availabilityRequestIdRef = React.useRef(0);
  const bookingAbortRef = React.useRef<AbortController | null>(null);
  const bookingRequestIdRef = React.useRef(0);
  const isSubmittingBookingRef = React.useRef(false);
  const inFlightTokenRefreshRef = React.useRef<Promise<string | null> | null>(
    null
  );
  const accessTokenRef = React.useRef<string | null>(accessToken ?? null);
  const isMountedRef = React.useRef(true);
  const hasMountedRef = React.useRef(false);

  React.useEffect(() => {
    accessTokenRef.current = accessToken ?? null;
  }, [accessToken]);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const navigateToLogin = React.useCallback(
    (url: string) => {
      if (onNavigateToLogin) {
        onNavigateToLogin(url);
        return;
      }
      if (typeof window !== "undefined") {
        window.location.assign(url);
      }
    },
    [onNavigateToLogin]
  );

  const refreshAccessToken = React.useCallback(async (): Promise<
    string | null
  > => {
    if (inFlightTokenRefreshRef.current) {
      return inFlightTokenRefreshRef.current;
    }

    const refreshTask = (async () => {
      try {
        const refreshedProfile = await refreshProfile();
        if (!refreshedProfile) {
          return null;
        }
        const nextToken = readStoredPatientAccessToken();
        if (!nextToken) {
          return null;
        }
        accessTokenRef.current = nextToken;
        return nextToken;
      } finally {
        inFlightTokenRefreshRef.current = null;
      }
    })();

    inFlightTokenRefreshRef.current = refreshTask;
    return refreshTask;
  }, [refreshProfile]);

  const loadSlotsForDate = React.useCallback(
    async (doctorId: number, slotDate: string) => {
      availabilityAbortRef.current?.abort();
      const controller = new AbortController();
      availabilityAbortRef.current = controller;
      const requestId = ++availabilityRequestIdRef.current;

      setIsLoadingAvailability(true);
      setAvailabilityError(null);

      try {
        const fetchedSlots = await fetchDoctorSlotsForDate(
          doctorId,
          slotDate,
          {
            signal: controller.signal,
            service,
          }
        );

        if (
          controller.signal.aborted ||
          requestId !== availabilityRequestIdRef.current
        ) {
          return;
        }

        const filteredForDate = fetchedSlots.filter(
          (slot) => slot.date === slotDate
        );
        setDateSlots(filteredForDate);
        setSelectedSlotId((prev) =>
          reconcileSelectedSlotId(prev, filteredForDate, slotDate, referenceNow)
        );
        setAvailabilityError(null);
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          requestId !== availabilityRequestIdRef.current
        ) {
          return;
        }
        setAvailabilityError(getReadableErrorMessage(err));
      } finally {
        if (requestId === availabilityRequestIdRef.current) {
          setIsLoadingAvailability(false);
        }
      }
    },
    [referenceNow, service]
  );

  const loadDoctorProfile = React.useCallback(
    async (doctorId: number) => {
      profileAbortRef.current?.abort();
      availabilityAbortRef.current?.abort();

      const controller = new AbortController();
      profileAbortRef.current = controller;
      const requestId = ++profileRequestIdRef.current;

      setIsLoadingProfile(true);
      setProfileError(null);
      setIsNotFound(false);
      setImageLoadFailed(false);

      try {
        const result = await fetchDoctorProfileById(doctorId, {
          signal: controller.signal,
          service,
        });

        if (
          controller.signal.aborted ||
          requestId !== profileRequestIdRef.current
        ) {
          return;
        }

        if (result.notFound || !result.doctor) {
          setDoctor(null);
          setIsNotFound(true);
          setAvailableDates([]);
          setSelectedDate(null);
          setDateSlots([]);
          setSelectedSlotId(null);
          return;
        }

        const loadedDoctor = result.doctor;
        setDoctor(loadedDoctor);
        setSelectedMode((prev) =>
          prev && loadedDoctor.consultationModes.includes(prev) ? prev : null
        );

        let dates = extractAvailableDates(
          loadedDoctor.availableSlots,
          referenceNow
        );

        if (dates.length === 0) {
          const allSlots = await fetchDoctorSlotsForDate(doctorId, undefined, {
            signal: controller.signal,
            service,
          });
          if (
            controller.signal.aborted ||
            requestId !== profileRequestIdRef.current
          ) {
            return;
          }
          dates = extractAvailableDates(allSlots, referenceNow);
        }

        setAvailableDates(dates);
        const firstDate = dates[0] ?? null;
        setSelectedDate(firstDate);
        setSelectedSlotId(null);

        if (firstDate) {
          void loadSlotsForDate(doctorId, firstDate);
        } else {
          setDateSlots([]);
        }
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          requestId !== profileRequestIdRef.current
        ) {
          return;
        }
        setProfileError(getReadableErrorMessage(err));
      } finally {
        if (requestId === profileRequestIdRef.current) {
          setIsLoadingProfile(false);
        }
      }
    },
    [loadSlotsForDate, referenceNow, service]
  );

  React.useEffect(() => {
    const isInitialMount = !hasMountedRef.current;
    hasMountedRef.current = true;

    if (parsedDoctorId === null) {
      return;
    }

    if (
      isInitialMount &&
      (sanitizedInitialDoctor ||
        initialProfileError ||
        initialNotFound ||
        initialIsLoadingProfile)
    ) {
      return;
    }

    void loadDoctorProfile(parsedDoctorId);
  }, [
    initialIsLoadingProfile,
    initialNotFound,
    initialProfileError,
    loadDoctorProfile,
    parsedDoctorId,
    sanitizedInitialDoctor,
  ]);

  React.useEffect(() => {
    return () => {
      profileAbortRef.current?.abort();
      availabilityAbortRef.current?.abort();
      bookingAbortRef.current?.abort();
    };
  }, []);

  const handleSelectDate = (date: string) => {
    if (date === selectedDate && !availabilityError) {
      return;
    }
    setSelectedDate(date);
    setSelectedSlotId(null);
    setBookingValidationErrors(null);
    setBookingError(null);
    setIsReviewStep(false);
    setIsConfirmed(false);
    if (parsedDoctorId !== null) {
      void loadSlotsForDate(parsedDoctorId, date);
    }
  };

  const handleRefreshSlots = () => {
    if (parsedDoctorId !== null && selectedDate) {
      void loadSlotsForDate(parsedDoctorId, selectedDate);
    }
  };

  const handleSelectMode = (mode: PatientConsultationType) => {
    setSelectedMode(mode);
    setBookingError(null);
    setBookingValidationErrors((prev) =>
      prev ? { ...prev, modeError: undefined, formError: undefined } : null
    );
  };

  const handleSelectSlot = (slotId: number) => {
    setSelectedSlotId(slotId);
    setBookingSuccess(null);
    setBookingError(null);
    setIsReviewStep(false);
    setIsConfirmed(false);
    setBookingValidationErrors((prev) =>
      prev ? { ...prev, slotError: undefined, formError: undefined } : null
    );
  };

  const { orderedSlots, selectableSlots } = React.useMemo(() => {
    if (!selectedDate) {
      return {
        orderedSlots: [] as OrderedDoctorSlotEntry[],
        selectableSlots: [] as PatientDoctorAvailableSlot[],
      };
    }
    return partitionSlotsForDate(dateSlots, selectedDate, referenceNow);
  }, [dateSlots, referenceNow, selectedDate]);

  const activeSelectedSlot = React.useMemo(
    () =>
      selectedSlotId !== null
        ? selectableSlots.find((slot) => slot.id === selectedSlotId) ?? null
        : null,
    [selectableSlots, selectedSlotId]
  );

  const loginRedirectUrl = React.useMemo(
    () =>
      parsedDoctorId !== null
        ? buildDoctorBookingLoginRedirectUrl(parsedDoctorId)
        : PATIENT_ROUTES.login,
    [parsedDoctorId]
  );

  const handleProceedToReview = () => {
    if (!isPatientSession) {
      if (!isNonPatientSignedIn) {
        navigateToLogin(loginRedirectUrl);
      }
      return;
    }

    const validation = validateDoctorBookingForm({
      doctor,
      selectedMode,
      selectedDate,
      selectedSlot: activeSelectedSlot,
      reasonForVisit,
      referenceNow,
    });

    if (!validation.valid) {
      setBookingValidationErrors(validation);
      setIsReviewStep(false);
      return;
    }

    setBookingValidationErrors(null);
    setBookingError(null);
    setBookingSuccess(null);
    setIsConfirmed(false);
    setIsReviewStep(true);
  };

  const handleSubmitBooking = async (
    event?: React.FormEvent<HTMLFormElement>
  ) => {
    if (event) {
      event.preventDefault();
    }

    if (isSubmittingBookingRef.current) {
      return;
    }

    if (!doctor) {
      return;
    }

    if (isNonPatientSignedIn || (user && user.role !== "PATIENT")) {
      setBookingError({
        statusCode: 403,
        title: "Patient authorization required",
        message: "Only authenticated patient accounts can book appointments.",
        shouldRefreshAvailability: false,
        shouldClearSelectedSlot: false,
        shouldRedirectToLogin: false,
        fieldErrors: {},
      });
      return;
    }

    const activeToken =
      accessTokenRef.current ?? readStoredPatientAccessToken();
    if (!isPatientSession || !activeToken) {
      navigateToLogin(loginRedirectUrl);
      return;
    }

    const validation = validateDoctorBookingForm({
      doctor,
      selectedMode,
      selectedDate,
      selectedSlot: activeSelectedSlot,
      reasonForVisit,
      referenceNow,
    });

    if (!validation.valid || !selectedMode || !activeSelectedSlot) {
      setBookingValidationErrors(validation);
      setIsReviewStep(false);
      setIsConfirmed(false);
      return;
    }

    if (!isConfirmed) {
      setBookingValidationErrors({
        valid: false,
        formError:
          "Please confirm that you understand this appointment request will initially have PENDING status.",
      });
      return;
    }

    bookingAbortRef.current?.abort();
    const controller = new AbortController();
    bookingAbortRef.current = controller;
    const requestId = ++bookingRequestIdRef.current;

    isSubmittingBookingRef.current = true;
    setIsSubmittingBooking(true);
    setBookingValidationErrors(null);
    setBookingError(null);

    try {
      const result = await submitDoctorBookingRequest({
        doctor,
        slot: activeSelectedSlot,
        consultationType: selectedMode,
        reasonForVisit,
        auth: {
          isAuthenticated,
          isLoading: isAuthLoading,
          role: user?.role ?? null,
          isActive: user?.isActive,
          hasProfile: Boolean(profile),
          accessToken: activeToken,
          refreshAccessToken,
        },
        appointmentsService,
        signal: controller.signal,
      });

      if (
        !isMountedRef.current ||
        controller.signal.aborted ||
        requestId !== bookingRequestIdRef.current
      ) {
        return;
      }

      if (result.status === "unauthenticated") {
        navigateToLogin(result.redirectUrl);
        return;
      }

      setBookingSuccess(result.appointment);
      setSelectedSlotId(null);
      setIsReviewStep(false);
      setIsConfirmed(false);
      setReasonForVisit("");
      setBookingValidationErrors(null);
      setBookingError(null);
      showToast({
        variant: "success",
        title: "Appointment Booked",
        message: `Your appointment request with Dr. ${doctor.fullName} has been submitted.`,
        href: PATIENT_ROUTES.appointments,
      });

      if (selectedDate) {
        void loadSlotsForDate(doctor.userId, selectedDate);
      }
    } catch (err) {
      if (
        !isMountedRef.current ||
        isAbortError(err) ||
        controller.signal.aborted ||
        requestId !== bookingRequestIdRef.current
      ) {
        return;
      }

      const outcome = classifyBookingSubmissionError(err);
      setBookingError(outcome);
      showToast({
        variant: "error",
        title: outcome.title,
        message: outcome.message,
      });

      if (
        outcome.fieldErrors.consultationType ||
        outcome.fieldErrors.slot ||
        outcome.fieldErrors.reasonForVisit
      ) {
        setBookingValidationErrors({
          valid: false,
          modeError: outcome.fieldErrors.consultationType,
          slotError: outcome.fieldErrors.slot,
          reasonError: outcome.fieldErrors.reasonForVisit,
        });
      }

      if (outcome.shouldClearSelectedSlot) {
        setSelectedSlotId(null);
        setIsReviewStep(false);
        setIsConfirmed(false);
      }

      if (outcome.shouldRefreshAvailability && selectedDate) {
        void loadSlotsForDate(doctor.userId, selectedDate);
      }

      if (outcome.shouldRedirectToLogin || isUnauthorizedError(err)) {
        try {
          await logout();
        } catch {
          // Ignore logout cleanup errors.
        }
        navigateToLogin(loginRedirectUrl);
      }
    } finally {
      isSubmittingBookingRef.current = false;
      if (isMountedRef.current && requestId === bookingRequestIdRef.current) {
        setIsSubmittingBooking(false);
      }
    }
  };

  const verification = doctor
    ? getVerificationBadgeConfig(doctor.verificationStatus)
    : null;
  const VerificationIcon = verification?.icon ?? ShieldAlert;

  const experienceLabel =
    doctor && doctor.experienceYears >= 0
      ? `${doctor.experienceYears} ${doctor.experienceYears === 1 ? "year" : "years"} experience`
      : "Experience not listed";

  const feeLabel =
    doctor && doctor.consultationFee >= 0
      ? `₹${doctor.consultationFee}`
      : "Fee unavailable";

  const workspaceBody = (
    <div className="space-y-6">
      {/* Top navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={PATIENT_ROUTES.doctors}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Doctors
        </Link>

        <div className="flex items-center gap-2">
          <Badge variant={isPatientSession ? "teal" : "primary"} dot>
            {isPatientSession ? "Patient Portal" : "Public Profile"}
          </Badge>
          {isPatientSession && (
            <Link
              href={PATIENT_ROUTES.dashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              Patient Dashboard
            </Link>
          )}
        </div>
      </div>

      {isNonPatientSignedIn && (
        <Alert variant="info" title="Viewing Public Doctor Profile">
          You are currently viewing this profile in public preview mode. Patient
          booking actions require a signed-in patient account.
        </Alert>
      )}

      {isLoadingProfile ? (
        <ProfileLoadingSkeleton />
      ) : isNotFound ? (
        <DoctorNotFoundState isInvalidId={parsedDoctorId === null} />
      ) : profileError || !doctor ? (
        <Alert variant="error" title="Could not load doctor profile">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {profileError ||
                "An unexpected error occurred while loading profile."}
            </p>
            {parsedDoctorId !== null && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadDoctorProfile(parsedDoctorId)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Doctor Profile Details */}
          <div className="space-y-6 lg:col-span-7">
            <Card className="overflow-hidden border-slate-200/90">
              <div className="h-2 w-full bg-gradient-to-r from-[#0b1f3a] via-sky-600 to-teal-500" />
              <CardContent className="space-y-6 p-6">
                {/* Identity Header */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    {doctor.profileImage && !imageLoadFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doctor.profileImage}
                        alt={doctor.fullName}
                        onError={() => setImageLoadFailed(true)}
                        className="h-16 w-16 shrink-0 rounded-full border border-teal-200 object-cover"
                      />
                    ) : (
                      <Avatar
                        name={doctor.fullName}
                        size="lg"
                        className="h-16 w-16 text-lg"
                      />
                    )}
                    <div className="min-w-0">
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        {doctor.fullName}
                      </h1>
                      <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-sky-700">
                        <Stethoscope
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{doctor.specialization}</span>
                      </p>
                      {doctor.qualification && (
                        <p className="mt-1 text-sm text-slate-600">
                          {doctor.qualification}
                        </p>
                      )}
                    </div>
                  </div>

                  {verification && (
                    <Badge
                      variant={verification.variant}
                      className="shrink-0 self-start whitespace-nowrap"
                    >
                      <VerificationIcon
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      {verification.label}
                    </Badge>
                  )}
                </div>

                {verification &&
                  doctor.verificationStatus.trim().toUpperCase() !==
                    "VERIFIED" && (
                    <Alert
                      variant={
                        doctor.verificationStatus.trim().toUpperCase() ===
                        "REJECTED"
                          ? "error"
                          : "warning"
                      }
                      title={verification.label}
                    >
                      {verification.description}
                    </Alert>
                  )}

                {/* Key Metrics */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Experience
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <Award
                        className="h-4 w-4 shrink-0 text-teal-600"
                        aria-hidden="true"
                      />
                      <span>{experienceLabel}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Consultation Fee
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {feeLabel}
                    </p>
                  </div>
                </div>

                {/* Biography */}
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    About Doctor
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-700">
                    {doctor.bio ??
                      "Professional biography is not available for this doctor."}
                  </p>
                </div>

                {/* Clinic Address */}
                {doctor.clinicAddress && (
                  <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-white p-4">
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <MapPin
                        className="h-4 w-4 text-sky-600"
                        aria-hidden="true"
                      />
                      Clinic Address
                    </h2>
                    <p className="text-sm text-slate-600">
                      {doctor.clinicAddress}
                    </p>
                  </div>
                )}

                {/* Supported Consultation Modes */}
                <div className="space-y-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Consultation Mode
                  </h2>
                  {doctor.consultationModes.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No consultation modes listed.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {doctor.consultationModes.map((mode) => {
                        const isModeSelected = selectedMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            aria-pressed={isModeSelected}
                            onClick={() => handleSelectMode(mode)}
                            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                              isModeSelected
                                ? "border-teal-600 bg-teal-50/70 ring-2 ring-teal-500/20"
                                : "border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50"
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                isModeSelected
                                  ? "bg-teal-600 text-white"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {mode === "VIRTUAL" ? (
                                <Video className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <MapPin
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900">
                                {formatConsultationModeLabel(mode)}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {formatConsultationModeDescription(mode)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right column: Date Selection & Slot Availability */}
          <div className="space-y-6 lg:col-span-5">
            <Card id="booking-section" className="scroll-mt-24 border-slate-200/90">
              <CardContent className="space-y-5 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                      <CalendarClock
                        className="h-5 w-5 text-sky-600"
                        aria-hidden="true"
                      />
                      Available Slots
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Select a date to inspect open consultation times.
                    </p>
                  </div>

                  {selectedDate && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRefreshSlots}
                      disabled={isLoadingAvailability}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          isLoadingAvailability ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                      Refresh
                    </Button>
                  )}
                </div>

                {/* Available Dates */}
                {availableDates.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                    <Calendar
                      className="mx-auto h-7 w-7 text-slate-400"
                      aria-hidden="true"
                    />
                    <p className="mt-2.5 text-sm font-semibold text-slate-800">
                      No available dates
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      This doctor currently has no open consultation dates.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Select Date
                      </p>
                      <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-label="Available dates"
                      >
                        {availableDates.map((date) => {
                          const isDateSelected = selectedDate === date;
                          return (
                            <button
                              key={date}
                              type="button"
                              aria-pressed={isDateSelected}
                              onClick={() => handleSelectDate(date)}
                              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                                isDateSelected
                                  ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/60"
                              }`}
                            >
                              {formatDateOnlyConsistent(date, {
                                includeWeekday: true,
                              })}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Slots for Selected Date */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          {selectedDate
                            ? `Time Slots · ${formatDateOnlyConsistent(selectedDate, { includeWeekday: true, includeYear: true })}`
                            : "Time Slots"}
                        </p>
                        {!isLoadingAvailability && !availabilityError && (
                          <span className="text-xs text-slate-500">
                            {selectableSlots.length} open
                          </span>
                        )}
                      </div>

                      {isLoadingAvailability ? (
                        <div
                          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                          aria-busy="true"
                          aria-label="Loading available slots"
                        >
                          <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                          <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                          <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                          <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                        </div>
                      ) : availabilityError ? (
                        <Alert variant="error" title="Could not load time slots">
                          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p>{availabilityError}</p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleRefreshSlots}
                            >
                              <RefreshCw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Retry
                            </Button>
                          </div>
                        </Alert>
                      ) : orderedSlots.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-7 text-center">
                          <Clock
                            className="mx-auto h-6 w-6 text-slate-400"
                            aria-hidden="true"
                          />
                          <p className="mt-2 text-sm font-medium text-slate-800">
                            No slots available for this date
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Please choose another date or refresh to check for
                            updates.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {orderedSlots.map(
                              ({
                                slot,
                                isPast,
                                isUnavailable,
                                isSelectable,
                              }) => {
                                const isSlotSelected =
                                  isSelectable && selectedSlotId === slot.id;
                                const timeRange = `${formatClockTime(slot.startTime)} – ${formatClockTime(slot.endTime)}`;

                                if (!isSelectable) {
                                  return (
                                    <button
                                      key={slot.id}
                                      type="button"
                                      disabled
                                      aria-disabled="true"
                                      className="flex cursor-not-allowed items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2.5 text-left text-slate-400"
                                    >
                                      <span className="text-xs font-medium line-through">
                                        {timeRange}
                                      </span>
                                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                                        {isPast
                                          ? "Past"
                                          : isUnavailable
                                            ? "Unavailable"
                                            : "Closed"}
                                      </span>
                                    </button>
                                  );
                                }

                                return (
                                  <button
                                    key={slot.id}
                                    type="button"
                                    aria-pressed={isSlotSelected}
                                    onClick={() => handleSelectSlot(slot.id)}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                                      isSlotSelected
                                        ? "border-teal-600 bg-teal-50 text-teal-900 ring-2 ring-teal-500/20"
                                        : "border-slate-200 bg-white text-slate-800 hover:border-sky-300 hover:bg-sky-50/50"
                                    }`}
                                  >
                                    <span className="text-xs font-semibold">
                                      {timeRange}
                                    </span>
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                        isSlotSelected
                                          ? "bg-teal-600 text-white"
                                          : "bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      {isSlotSelected ? "Selected" : "Available"}
                                    </span>
                                  </button>
                                );
                              }
                            )}
                          </div>

                          {selectableSlots.length === 0 && (
                            <p className="text-xs text-slate-500">
                              All listed slots for this date are either in the
                              past or no longer available.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}

                {/* Visual-only slot selection preview when not yet in review/success */}
                {activeSelectedSlot &&
                  selectedDate &&
                  !isReviewStep &&
                  !bookingSuccess && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
                      <div className="flex items-start gap-2.5">
                        <Info
                          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                          aria-hidden="true"
                        />
                        <div className="space-y-1 text-xs text-teal-900">
                          <p className="font-semibold">
                            Selected Slot Preview (Booking Not Submitted)
                          </p>
                          <p>
                            {formatDateOnlyConsistent(selectedDate, {
                              includeWeekday: true,
                              includeYear: true,
                            })}{" "}
                            · {formatClockTime(activeSelectedSlot.startTime)} –{" "}
                            {formatClockTime(activeSelectedSlot.endTime)}
                          </p>
                          {selectedMode && (
                            <p>
                              Mode: {formatConsultationModeLabel(selectedMode)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                {/* Booking Success Confirmation */}
                {bookingSuccess && (
                  <div
                    className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4"
                    role="status"
                    aria-live="polite"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <CalendarCheck
                          className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
                          aria-hidden="true"
                        />
                        <div>
                          <h3 className="text-sm font-semibold text-emerald-950">
                            Appointment Request Submitted
                          </h3>
                          <p className="mt-0.5 text-xs text-emerald-800">
                            Your appointment request has been submitted with{" "}
                            <span className="font-semibold">PENDING</span>{" "}
                            status and awaits doctor approval.
                          </p>
                        </div>
                      </div>
                      <Badge variant="warning" className="shrink-0">
                        PENDING
                      </Badge>
                    </div>

                    <dl className="grid grid-cols-1 gap-2 rounded-lg border border-emerald-200/80 bg-white/90 p-3 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="font-medium text-slate-500">
                          Appointment ID
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          #{bookingSuccess.id}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-slate-500">Doctor</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {bookingSuccess.doctor?.fullName || doctor.fullName}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-slate-500">
                          Consultation Mode
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {formatConsultationModeLabel(
                            bookingSuccess.consultationType
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-slate-500">
                          Date &amp; Time
                        </dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">
                          {formatDateOnlyConsistent(
                            bookingSuccess.appointmentDate,
                            {
                              includeWeekday: true,
                              includeYear: true,
                            }
                          )}{" "}
                          · {formatClockTime(bookingSuccess.startTime)} –{" "}
                          {formatClockTime(bookingSuccess.endTime)}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={PATIENT_ROUTES.appointments}
                        className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-700"
                      >
                        View My Appointments
                      </Link>
                    </div>
                  </div>
                )}

                {/* Public unauthenticated user: redirect to login preserving doctor route */}
                {!isPatientSession && !isNonPatientSignedIn && !isAuthLoading && (
                  <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                    <p className="text-xs font-semibold text-sky-950">
                      Sign in as a patient to request this appointment
                    </p>
                    <p className="text-xs text-sky-800">
                      Only authenticated patient accounts can request
                      appointments. Signing in will return you directly to{" "}
                      {doctor.fullName}&apos;s profile.
                    </p>
                    <Link
                      href={loginRedirectUrl}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-sky-700"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      Sign In as Patient to Book
                    </Link>
                  </div>
                )}

                {/* Authenticated PATIENT booking form */}
                {isPatientSession && (
                  <form
                    onSubmit={handleSubmitBooking}
                    noValidate
                    className="space-y-4 border-t border-slate-200 pt-4"
                    aria-label="Appointment booking form"
                  >
                    {bookingError && (
                      <Alert variant="error" title={bookingError.title}>
                        <div className="space-y-2">
                          <p>{bookingError.message}</p>
                          <div className="flex flex-wrap gap-2">
                            {bookingError.shouldRefreshAvailability &&
                              selectedDate && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={handleRefreshSlots}
                                  disabled={isLoadingAvailability}
                                >
                                  <RefreshCw
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Refresh Slots
                                </Button>
                              )}
                          </div>
                        </div>
                      </Alert>
                    )}

                    {(bookingValidationErrors?.formError ||
                      bookingValidationErrors?.modeError ||
                      bookingValidationErrors?.dateError ||
                      bookingValidationErrors?.slotError) && (
                      <Alert variant="warning" title="Booking details required">
                        <ul className="list-disc space-y-1 pl-4 text-xs">
                          {bookingValidationErrors.formError && (
                            <li>{bookingValidationErrors.formError}</li>
                          )}
                          {bookingValidationErrors.modeError && (
                            <li>{bookingValidationErrors.modeError}</li>
                          )}
                          {bookingValidationErrors.dateError && (
                            <li>{bookingValidationErrors.dateError}</li>
                          )}
                          {bookingValidationErrors.slotError && (
                            <li>{bookingValidationErrors.slotError}</li>
                          )}
                        </ul>
                      </Alert>
                    )}

                    {!isReviewStep ? (
                      <>
                        <div className="space-y-1.5">
                          <Textarea
                            label="Reason for Visit (Optional)"
                            name="reasonForVisit"
                            value={reasonForVisit}
                            onChange={(e) => {
                              setReasonForVisit(e.target.value);
                              if (bookingValidationErrors?.reasonError) {
                                setBookingValidationErrors((prev) =>
                                  prev
                                    ? { ...prev, reasonError: undefined }
                                    : null
                                );
                              }
                            }}
                            placeholder="Briefly describe your symptoms or reason for consultation..."
                            rows={3}
                            maxLength={PATIENT_BOOKING_REASON_MAX_LENGTH + 50}
                            error={bookingValidationErrors?.reasonError}
                            hint={`${reasonForVisit.trim().length}/${PATIENT_BOOKING_REASON_MAX_LENGTH} characters`}
                            disabled={isSubmittingBooking}
                          />
                        </div>

                        <Button
                          type="button"
                          className="w-full"
                          size="lg"
                          onClick={handleProceedToReview}
                          disabled={
                            isLoadingAvailability || isSubmittingBooking
                          }
                        >
                          Review Appointment Request
                        </Button>
                      </>
                    ) : (
                      activeSelectedSlot &&
                      selectedDate &&
                      selectedMode && (
                        <div className="space-y-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">
                              Review Appointment Request
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-600">
                              Your request will initially have{" "}
                              <span className="font-semibold text-amber-700">
                                PENDING
                              </span>{" "}
                              status and awaits doctor approval.
                            </p>
                          </div>

                          <dl className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs sm:grid-cols-2">
                            <div>
                              <dt className="font-medium text-slate-500">
                                Doctor
                              </dt>
                              <dd className="mt-0.5 font-semibold text-slate-900">
                                {doctor.fullName}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-medium text-slate-500">
                                Consultation Mode
                              </dt>
                              <dd className="mt-0.5 font-semibold text-slate-900">
                                {formatConsultationModeLabel(selectedMode)}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-medium text-slate-500">
                                Date
                              </dt>
                              <dd className="mt-0.5 font-semibold text-slate-900">
                                {formatDateOnlyConsistent(selectedDate, {
                                  includeWeekday: true,
                                  includeYear: true,
                                })}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-medium text-slate-500">
                                Time Slot
                              </dt>
                              <dd className="mt-0.5 font-semibold text-slate-900">
                                {formatClockTime(activeSelectedSlot.startTime)}{" "}
                                – {formatClockTime(activeSelectedSlot.endTime)}
                              </dd>
                            </div>
                            {reasonForVisit.trim() && (
                              <div className="sm:col-span-2">
                                <dt className="font-medium text-slate-500">
                                  Reason for Visit
                                </dt>
                                <dd className="mt-0.5 text-slate-800">
                                  {reasonForVisit.trim()}
                                </dd>
                              </div>
                            )}
                          </dl>

                          <Checkbox
                            label="I confirm these booking details"
                            description="I understand this appointment request will be submitted with PENDING status and awaits doctor approval."
                            checked={isConfirmed}
                            onChange={(e) => {
                              setIsConfirmed(e.target.checked);
                              if (bookingValidationErrors?.formError) {
                                setBookingValidationErrors((prev) =>
                                  prev ? { ...prev, formError: undefined } : null
                                );
                              }
                            }}
                            disabled={isSubmittingBooking}
                          />

                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Button
                              type="button"
                              variant="outline"
                              className="sm:flex-1"
                              onClick={() => {
                                setIsReviewStep(false);
                                setIsConfirmed(false);
                                setBookingValidationErrors(null);
                              }}
                              disabled={isSubmittingBooking}
                            >
                              Back to Edit
                            </Button>
                            <Button
                              type="submit"
                              className="sm:flex-1"
                              isLoading={isSubmittingBooking}
                              disabled={isSubmittingBooking}
                            >
                              Submit Appointment Request
                            </Button>
                          </div>
                        </div>
                      )
                    )}
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );

  if (isPatientSession) {
    return workspaceBody;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <LandingNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {workspaceBody}
      </main>
      <LandingFooter />
    </div>
  );
}
