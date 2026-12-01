import { env } from "@/lib/env";
import { ApiClientError, apiClient } from "@/services/api/client";
import { assertAndMapAppointment } from "@/services/patient-appointments/patient-appointments.mapper";
import {
  assertPatientRequestAuth,
  attemptPatientTokenRefresh,
  executeWithAuthRetry,
  isUnauthorizedError,
} from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  BackendConversationSummaryDto,
  BackendMedicalRecordDto,
  BackendMedicineItemDto,
  BackendMessageResponse,
  BackendNotificationDto,
  BackendPaymentDto,
  BackendPrescriptionDoctorInfoDto,
  BackendPrescriptionDto,
  PatientConversationPreview,
  PatientDashboardAppointment,
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientDashboardSectionError,
  PatientDashboardSectionResult,
  PatientDashboardSnapshot,
  PatientNotification,
  PatientPayment,
  PatientPaymentStatus,
  PatientPrescriptionDoctorInfo,
  PatientPrescriptionMedicine,
} from "@/types";
import type {
  PatientDashboardAdapter,
  PatientDashboardRequestOptions,
  PrescriptionPdfDownloadResult,
} from "./patient-dashboard.adapter";

/**
 * Verified FastAPI endpoints from `origin/backend`.
 */
export const PATIENT_DASHBOARD_ENDPOINTS = {
  appointments: "/appointments/my",
  medicalRecords: "/medical-records/my",
  prescriptions: "/prescriptions/my",
  prescriptionPdf: (prescriptionId: number) =>
    `/prescriptions/${encodeURIComponent(String(prescriptionId))}/pdf`,
  notifications: "/notifications",
  markNotificationRead: (notificationId: number) =>
    `/notifications/${encodeURIComponent(String(notificationId))}/read`,
  markAllNotificationsRead: "/notifications/read-all",
  payments: "/payments/my",
  conversations: "/messages/conversations",
} as const;

const VALID_PAYMENT_STATUSES: ReadonlySet<PatientPaymentStatus> = new Set([
  "PENDING",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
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

function invalidResponseError(message: string): ApiClientError {
  return new ApiClientError(
    {
      message,
      code: "INVALID_DASHBOARD_RESPONSE",
      statusCode: 502,
    },
    502
  );
}

/* -------------------------------------------------------------------------- */
/*                        DTO Validators & Mappers                            */
/* -------------------------------------------------------------------------- */

function assertAndMapMedicalRecord(
  raw: unknown
): PatientDashboardMedicalRecord {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.patient_id) ||
    !isFiniteNumber(raw.uploaded_by) ||
    !isNullableNumber(raw.appointment_id) ||
    !isNonEmptyString(raw.title) ||
    !isNullableString(raw.description) ||
    !isNonEmptyString(raw.file_url) ||
    !isNonEmptyString(raw.file_type) ||
    !isFiniteNumber(raw.file_size) ||
    raw.file_size < 0 ||
    !isNonEmptyString(raw.created_at)
  ) {
    throw invalidResponseError(
      "Malformed medical record payload received from server."
    );
  }

  const dto = raw as unknown as BackendMedicalRecordDto;
  return {
    id: dto.id,
    patientId: dto.patient_id,
    uploadedBy: dto.uploaded_by,
    appointmentId: dto.appointment_id ?? null,
    title: dto.title,
    description: dto.description ?? null,
    fileUrl: dto.file_url,
    fileType: dto.file_type,
    fileSize: dto.file_size,
    createdAt: dto.created_at,
  };
}

function assertAndMapMedicineItem(raw: unknown): PatientPrescriptionMedicine {
  if (
    !isRecord(raw) ||
    !isNonEmptyString(raw.name) ||
    !isNonEmptyString(raw.dosage) ||
    !isNonEmptyString(raw.frequency) ||
    !isNonEmptyString(raw.duration) ||
    !isNullableString(raw.instructions)
  ) {
    throw invalidResponseError(
      "Malformed prescription medicine item received from server."
    );
  }

  const dto = raw as unknown as BackendMedicineItemDto;
  return {
    name: dto.name,
    dosage: dto.dosage,
    frequency: dto.frequency,
    duration: dto.duration,
    instructions: dto.instructions ?? null,
  };
}

function assertAndMapPrescriptionDoctor(
  raw: unknown
): PatientPrescriptionDoctorInfo {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isNonEmptyString(raw.full_name) ||
    !isNullableString(raw.specialization) ||
    !isNullableString(raw.qualification)
  ) {
    throw invalidResponseError(
      "Malformed prescription doctor metadata received from server."
    );
  }

  const dto = raw as unknown as BackendPrescriptionDoctorInfoDto;
  return {
    id: dto.id,
    fullName: dto.full_name,
    specialization: dto.specialization ?? null,
    qualification: dto.qualification ?? null,
  };
}

function assertAndMapPrescription(raw: unknown): PatientDashboardPrescription {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.doctor_id) ||
    !isFiniteNumber(raw.patient_id) ||
    !isNullableNumber(raw.appointment_id) ||
    !isNonEmptyString(raw.diagnosis) ||
    !Array.isArray(raw.medicines) ||
    !isNullableString(raw.dosage_instructions) ||
    !isNullableString(raw.duration) ||
    !isNullableString(raw.additional_notes) ||
    !isNonEmptyString(raw.created_at) ||
    !isNonEmptyString(raw.updated_at)
  ) {
    throw invalidResponseError(
      "Malformed prescription payload received from server."
    );
  }

  const dto = raw as unknown as BackendPrescriptionDto;
  return {
    id: dto.id,
    doctorId: dto.doctor_id,
    patientId: dto.patient_id,
    appointmentId: dto.appointment_id ?? null,
    diagnosis: dto.diagnosis,
    medicines: dto.medicines.map(assertAndMapMedicineItem),
    dosageInstructions: dto.dosage_instructions ?? null,
    duration: dto.duration ?? null,
    additionalNotes: dto.additional_notes ?? null,
    doctor:
      dto.doctor !== undefined && dto.doctor !== null
        ? assertAndMapPrescriptionDoctor(dto.doctor)
        : null,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function assertAndMapNotification(raw: unknown): PatientNotification {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.user_id) ||
    !isNonEmptyString(raw.title) ||
    typeof raw.message !== "string" ||
    !isNonEmptyString(raw.notification_type) ||
    !isNullableNumber(raw.related_entity_id) ||
    !isNullableString(raw.related_entity_type) ||
    typeof raw.is_read !== "boolean" ||
    !isNonEmptyString(raw.created_at)
  ) {
    throw invalidResponseError(
      "Malformed notification payload received from server."
    );
  }

  const dto = raw as unknown as BackendNotificationDto;
  return {
    id: dto.id,
    userId: dto.user_id,
    title: dto.title,
    message: dto.message,
    notificationType: dto.notification_type,
    relatedEntityId: dto.related_entity_id ?? null,
    relatedEntityType: dto.related_entity_type ?? null,
    isRead: dto.is_read,
    createdAt: dto.created_at,
  };
}

function parsePaymentAmount(rawAmount: unknown): number {
  if (isFiniteNumber(rawAmount) && rawAmount >= 0) {
    return rawAmount;
  }
  if (isNonEmptyString(rawAmount)) {
    const parsed = Number(rawAmount);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  throw invalidResponseError(
    "Malformed payment amount received from server."
  );
}

function assertAndMapPayment(raw: unknown): PatientPayment {
  if (
    !isRecord(raw) ||
    !isFiniteNumber(raw.id) ||
    !isFiniteNumber(raw.appointment_id) ||
    !isFiniteNumber(raw.patient_id) ||
    !isFiniteNumber(raw.doctor_id) ||
    !isNonEmptyString(raw.currency) ||
    !isNonEmptyString(raw.gateway) ||
    !isNullableString(raw.gateway_order_id) ||
    !isNullableString(raw.gateway_payment_id) ||
    !VALID_PAYMENT_STATUSES.has(raw.status as PatientPaymentStatus) ||
    !isNullableString(raw.payment_method) ||
    !isNullableString(raw.paid_at) ||
    !isNonEmptyString(raw.created_at) ||
    !isNonEmptyString(raw.updated_at)
  ) {
    throw invalidResponseError("Malformed payment payload received from server.");
  }

  const dto = raw as unknown as BackendPaymentDto;
  return {
    id: dto.id,
    appointmentId: dto.appointment_id,
    patientId: dto.patient_id,
    doctorId: dto.doctor_id,
    amount: parsePaymentAmount(dto.amount),
    currency: dto.currency,
    gateway: dto.gateway,
    gatewayOrderId: dto.gateway_order_id ?? null,
    gatewayPaymentId: dto.gateway_payment_id ?? null,
    status: dto.status,
    paymentMethod: dto.payment_method ?? null,
    paidAt: dto.paid_at ?? null,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function assertAndMapConversation(raw: unknown): PatientConversationPreview {
  if (
    !isRecord(raw) ||
    !isNonEmptyString(raw.conversation_id) ||
    !isFiniteNumber(raw.other_user_id) ||
    typeof raw.other_user_name !== "string" ||
    !isNonEmptyString(raw.other_user_role) ||
    !isNullableNumber(raw.appointment_id) ||
    !isNullableString(raw.last_message) ||
    !isNullableString(raw.last_message_at) ||
    !isFiniteNumber(raw.unread_count) ||
    raw.unread_count < 0
  ) {
    throw invalidResponseError(
      "Malformed conversation summary payload received from server."
    );
  }

  const dto = raw as unknown as BackendConversationSummaryDto;
  return {
    conversationId: dto.conversation_id,
    otherUserId: dto.other_user_id,
    otherUserName: dto.other_user_name,
    otherUserRole: dto.other_user_role,
    appointmentId: dto.appointment_id ?? null,
    lastMessage: dto.last_message ?? null,
    lastMessageAt: dto.last_message_at ?? null,
    unreadCount: dto.unread_count,
  };
}

function assertArrayPayload<T>(
  raw: unknown,
  mapper: (item: unknown) => T,
  label: string
): T[] {
  if (!Array.isArray(raw)) {
    throw invalidResponseError(
      `Expected an array response for patient ${label}.`
    );
  }
  return raw.map(mapper);
}

/* -------------------------------------------------------------------------- */
/*                       Section Fetchers & Resilience                        */
/* -------------------------------------------------------------------------- */

async function fetchAppointmentsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientDashboardAppointment[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.appointments,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapAppointment, "appointments");
}

async function fetchMedicalRecordsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientDashboardMedicalRecord[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.medicalRecords,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapMedicalRecord, "medical records");
}

async function fetchPrescriptionsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientDashboardPrescription[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.prescriptions,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapPrescription, "prescriptions");
}

async function fetchNotificationsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientNotification[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.notifications,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapNotification, "notifications");
}

async function fetchPaymentsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientPayment[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.payments,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapPayment, "payments");
}

async function fetchConversationsRaw(
  token: string,
  signal?: AbortSignal
): Promise<PatientConversationPreview[]> {
  const raw = await apiClient.get<unknown>(
    PATIENT_DASHBOARD_ENDPOINTS.conversations,
    { token, signal }
  );
  return assertArrayPayload(raw, assertAndMapConversation, "conversations");
}

function sanitizeDownloadFilename(name: string, fallback: string): string {
  const cleaned = name.replace(/[/\\]/g, "_").trim();
  return cleaned || fallback;
}

function extractFilenameFromDisposition(
  headerValue: string | null,
  fallback: string
): string {
  if (!headerValue) return fallback;
  const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(headerValue);
  if (utfMatch?.[1]) {
    try {
      return sanitizeDownloadFilename(
        decodeURIComponent(utfMatch[1].trim()),
        fallback
      );
    } catch {
      return fallback;
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(headerValue);
  if (plainMatch?.[1]?.trim()) {
    return sanitizeDownloadFilename(plainMatch[1], fallback);
  }
  return fallback;
}

async function fetchPrescriptionPdfRaw(
  prescriptionId: number,
  token: string,
  signal?: AbortSignal
): Promise<PrescriptionPdfDownloadResult> {
  if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
    throw new ApiClientError(
      {
        message: "Invalid prescription identifier.",
        code: "INVALID_PRESCRIPTION_ID",
        statusCode: 400,
      },
      400
    );
  }

  const base = env.apiBaseUrl.replace(/\/+$/, "");
  const path = PATIENT_DASHBOARD_ENDPOINTS.prescriptionPdf(prescriptionId);
  const response = await fetch(`${base}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    credentials: "include",
    signal,
  });

  if (!response.ok) {
    let message = response.statusText || "Failed to download prescription PDF.";
    let code: string | undefined;
    try {
      const payload: unknown = await response.json();
      if (isRecord(payload)) {
        if (isNonEmptyString(payload.message)) {
          message = payload.message;
          if (typeof payload.code === "string") {
            code = payload.code;
          }
        } else if (
          isRecord(payload.error) &&
          isNonEmptyString(payload.error.message)
        ) {
          message = payload.error.message;
          if (typeof payload.error.code === "string") {
            code = payload.error.code;
          }
        } else if (isNonEmptyString(payload.detail)) {
          message = payload.detail;
          if (typeof payload.code === "string") {
            code = payload.code;
          }
        } else if (typeof payload.code === "string") {
          code = payload.code;
        }
      }
    } catch {
      // Non-JSON error response; fall back to status text.
    }

    throw new ApiClientError(
      {
        message,
        code,
        statusCode: response.status,
      },
      response.status
    );
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (
    contentType &&
    !contentType.includes("application/pdf") &&
    !contentType.includes("application/octet-stream")
  ) {
    throw invalidResponseError(
      "Unexpected content type received for prescription PDF."
    );
  }

  const blob = await response.blob();
  if (blob.size === 0) {
    throw invalidResponseError(
      "Empty prescription PDF payload received from server."
    );
  }

  const filename = extractFilenameFromDisposition(
    response.headers.get("content-disposition"),
    `healbytes-prescription-${prescriptionId}.pdf`
  );

  return { blob, filename };
}

async function executeSectionWithAuthRetry<T>(
  fetcher: (token: string, signal?: AbortSignal) => Promise<T>,
  options?: PatientDashboardRequestOptions
): Promise<ApiResponse<T>> {
  const data = await executeWithAuthRetry(fetcher, options);
  return { success: true, data };
}

function toSectionError(reason: unknown): PatientDashboardSectionError {
  if (reason instanceof ApiClientError) {
    return {
      message: reason.message,
      statusCode: reason.statusCode,
      code: reason.code,
    };
  }
  if (reason instanceof Error) {
    return { message: reason.message };
  }
  return { message: "Unable to load this section." };
}

function toSectionResult<T>(
  settled: PromiseSettledResult<T>
): PatientDashboardSectionResult<T> {
  if (settled.status === "fulfilled") {
    return {
      status: "fulfilled",
      data: settled.value,
      error: null,
    };
  }
  return {
    status: "rejected",
    data: null,
    error: toSectionError(settled.reason),
  };
}

export const apiPatientDashboardAdapter: PatientDashboardAdapter = {
  async getDashboardSnapshot(
    options?: PatientDashboardRequestOptions
  ): Promise<PatientDashboardSnapshot> {
    const token = assertPatientRequestAuth(options);
    const signal = options?.signal;

    const sectionFetchers = [
      (activeToken: string) => fetchAppointmentsRaw(activeToken, signal),
      (activeToken: string) => fetchMedicalRecordsRaw(activeToken, signal),
      (activeToken: string) => fetchPrescriptionsRaw(activeToken, signal),
      (activeToken: string) => fetchNotificationsRaw(activeToken, signal),
      (activeToken: string) => fetchPaymentsRaw(activeToken, signal),
      (activeToken: string) => fetchConversationsRaw(activeToken, signal),
    ] as const;

    const results = (await Promise.allSettled(
      sectionFetchers.map((fetchSection) => fetchSection(token))
    )) as [
      PromiseSettledResult<PatientDashboardAppointment[]>,
      PromiseSettledResult<PatientDashboardMedicalRecord[]>,
      PromiseSettledResult<PatientDashboardPrescription[]>,
      PromiseSettledResult<PatientNotification[]>,
      PromiseSettledResult<PatientPayment[]>,
      PromiseSettledResult<PatientConversationPreview[]>,
    ];

    const unauthorizedIndexes: number[] = [];
    results.forEach((result, index) => {
      if (
        result.status === "rejected" &&
        isUnauthorizedError(result.reason)
      ) {
        unauthorizedIndexes.push(index);
      }
    });

    if (unauthorizedIndexes.length > 0) {
      const refreshedToken = await attemptPatientTokenRefresh(options, token);

      if (refreshedToken) {
        const retried = await Promise.allSettled(
          unauthorizedIndexes.map((idx) => sectionFetchers[idx](refreshedToken))
        );
        unauthorizedIndexes.forEach((originalIdx, retryIdx) => {
          (results as PromiseSettledResult<unknown>[])[originalIdx] =
            retried[retryIdx];
        });
      }

      const allUnauthorized = results.every(
        (result) =>
          result.status === "rejected" && isUnauthorizedError(result.reason)
      );
      if (allUnauthorized) {
        const firstRejected = results[0];
        if (firstRejected.status === "rejected") {
          throw firstRejected.reason;
        }
      }
    }

    return {
      appointments: toSectionResult(results[0]),
      medicalRecords: toSectionResult(results[1]),
      prescriptions: toSectionResult(results[2]),
      notifications: toSectionResult(results[3]),
      payments: toSectionResult(results[4]),
      conversations: toSectionResult(results[5]),
      fetchedAt: new Date().toISOString(),
    };
  },

  getAppointments: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchAppointmentsRaw, options),

  getMedicalRecords: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchMedicalRecordsRaw, options),

  getPrescriptions: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchPrescriptionsRaw, options),

  getNotifications: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchNotificationsRaw, options),

  async markNotificationAsRead(
    notificationId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification>> {
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      throw new ApiClientError(
        {
          message: "Invalid notification identifier.",
          code: "INVALID_NOTIFICATION_ID",
          statusCode: 400,
        },
        400
      );
    }

    const data = await executeWithAuthRetry(async (activeToken, signal) => {
      const raw = await apiClient.patch<unknown>(
        PATIENT_DASHBOARD_ENDPOINTS.markNotificationRead(notificationId),
        undefined,
        { token: activeToken, signal }
      );
      return assertAndMapNotification(raw);
    }, options);

    return {
      success: true,
      message: "Notification marked as read.",
      data,
    };
  },

  async markAllNotificationsAsRead(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<null>> {
    const response = await executeWithAuthRetry(
      (activeToken, signal) =>
        apiClient.patch<BackendMessageResponse>(
          PATIENT_DASHBOARD_ENDPOINTS.markAllNotificationsRead,
          undefined,
          { token: activeToken, signal }
        ),
      options
    );

    if (!isRecord(response) || typeof response.success !== "boolean") {
      throw invalidResponseError(
        "Malformed response received when marking notifications as read."
      );
    }

    if (!response.success) {
      throw new ApiClientError(
        {
          message:
            response.message || "Failed to mark all notifications as read.",
          code: "NOTIFICATION_UPDATE_FAILED",
          statusCode: 500,
        },
        500
      );
    }

    return {
      success: true,
      message: response.message || "All notifications marked as read.",
      data: null,
    };
  },

  downloadPrescriptionPdf: (
    prescriptionId: number,
    options?: PatientDashboardRequestOptions
  ) =>
    executeWithAuthRetry(
      (activeToken, signal) =>
        fetchPrescriptionPdfRaw(prescriptionId, activeToken, signal),
      options
    ),

  getPayments: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchPaymentsRaw, options),

  getConversations: (options?: PatientDashboardRequestOptions) =>
    executeSectionWithAuthRetry(fetchConversationsRaw, options),
};
