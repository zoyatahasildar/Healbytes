import { ApiClientError } from "@/services/api/client";
import {
  extractPatientIdFromMockToken,
  getMockPatientAppointments,
  MOCK_PATIENT_NUMERIC_ID,
  mockPatientDelay,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import type {
  ApiResponse,
  PatientConversationPreview,
  PatientDashboardAppointment,
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientDashboardSnapshot,
  PatientNotification,
  PatientPayment,
} from "@/types";
import type {
  PatientDashboardAdapter,
  PatientDashboardMockScenario,
  PatientDashboardRequestOptions,
  PrescriptionPdfDownloadResult,
} from "./patient-dashboard.adapter";

/**
 * ISOLATED MOCK ADAPTER:
 * Used only when `env.useMockAuth` is enabled.
 * Contains strictly deterministic, fictional sample data and never calls live APIs.
 */

const MOCK_MEDICAL_RECORDS: readonly PatientDashboardMedicalRecord[] = [
  {
    id: 401,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    uploadedBy: MOCK_PATIENT_NUMERIC_ID,
    appointmentId: 103,
    title: "Complete Blood Count (Demo Lab Report)",
    description: "Routine baseline hematology panel prior to consultation.",
    fileUrl: "/uploads/demo-cbc-report.pdf",
    fileType: "application/pdf",
    fileSize: 482340,
    createdAt: "2026-11-17T16:40:00.000Z",
  },
  {
    id: 402,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    uploadedBy: 201,
    appointmentId: 101,
    title: "Allergy Skin Test Summary",
    description: "Diagnostic notes uploaded ahead of December follow-up.",
    fileUrl: "/uploads/demo-allergy-summary.pdf",
    fileType: "application/pdf",
    fileSize: 1258291,
    createdAt: "2026-11-28T10:15:00.000Z",
  },
];

const MOCK_PRESCRIPTIONS: readonly PatientDashboardPrescription[] = [
  {
    id: 501,
    doctorId: 203,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    appointmentId: 103,
    diagnosis: "Seasonal allergic rhinitis",
    medicines: [
      {
        name: "Cetirizine 10mg",
        dosage: "1 tablet",
        frequency: "Once daily at bedtime",
        duration: "14 days",
        instructions: "Take with water after evening meal.",
      },
      {
        name: "Saline Nasal Spray",
        dosage: "2 sprays per nostril",
        frequency: "Twice daily",
        duration: "14 days",
        instructions: "Use morning and evening as needed.",
      },
    ],
    dosageInstructions: "Complete the 14-day course and stay hydrated.",
    duration: "14 days",
    additionalNotes: "Schedule follow-up if congestion persists beyond 2 weeks.",
    doctor: {
      id: 203,
      fullName: "Dr. Priya Nair",
      specialization: "General Medicine",
      qualification: "MBBS, MD",
    },
    createdAt: "2026-11-18T11:40:00.000Z",
    updatedAt: "2026-11-18T11:40:00.000Z",
  },
];

const INITIAL_MOCK_NOTIFICATIONS: readonly PatientNotification[] = [
  {
    id: 601,
    userId: MOCK_PATIENT_NUMERIC_ID,
    title: "Appointment Approved",
    message:
      "Dr. Kavita Rao approved your virtual consultation for Dec 4 at 10:00 AM.",
    notificationType: "APPOINTMENT_APPROVED",
    relatedEntityId: 101,
    relatedEntityType: "appointment",
    isRead: false,
    createdAt: "2026-11-29T11:30:00.000Z",
  },
  {
    id: 602,
    userId: MOCK_PATIENT_NUMERIC_ID,
    title: "New Prescription Issued",
    message: "Dr. Priya Nair issued prescription #501 for your recent visit.",
    notificationType: "PRESCRIPTION_ISSUED",
    relatedEntityId: 501,
    relatedEntityType: "prescription",
    isRead: true,
    createdAt: "2026-11-18T11:42:00.000Z",
  },
];

const MOCK_PAYMENTS: readonly PatientPayment[] = [
  {
    id: 701,
    appointmentId: 101,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 201,
    amount: 750,
    currency: "INR",
    gateway: "razorpay",
    gatewayOrderId: "order_demo_101",
    gatewayPaymentId: "pay_demo_101",
    status: "SUCCESS",
    paymentMethod: "upi",
    paidAt: "2026-11-29T11:45:00.000Z",
    createdAt: "2026-11-29T11:40:00.000Z",
    updatedAt: "2026-11-29T11:45:00.000Z",
  },
  {
    id: 702,
    appointmentId: 102,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 202,
    amount: 900,
    currency: "INR",
    gateway: "razorpay",
    gatewayOrderId: "order_demo_102",
    gatewayPaymentId: null,
    status: "PENDING",
    paymentMethod: null,
    paidAt: null,
    createdAt: "2026-11-30T14:25:00.000Z",
    updatedAt: "2026-11-30T14:25:00.000Z",
  },
];

const MOCK_CONVERSATIONS: readonly PatientConversationPreview[] = [
  {
    conversationId: "conv_1_201",
    otherUserId: 201,
    otherUserName: "Dr. Kavita Rao",
    otherUserRole: "DOCTOR",
    appointmentId: 101,
    lastMessage:
      "Please upload any recent lab reports before Thursday's virtual check-in.",
    lastMessageAt: "2026-11-30T09:10:00.000Z",
    unreadCount: 1,
  },
  {
    conversationId: "conv_1_203",
    otherUserId: 203,
    otherUserName: "Dr. Priya Nair",
    otherUserRole: "DOCTOR",
    appointmentId: 103,
    lastMessage: "Your prescription summary has been attached.",
    lastMessageAt: "2026-11-18T11:45:00.000Z",
    unreadCount: 0,
  },
];

let mockNotificationsState: PatientNotification[] = cloneMockData(
  INITIAL_MOCK_NOTIFICATIONS
);

function cloneMockData<T>(items: readonly T[]): T[] {
  return items.map((item) => structuredClone(item));
}

export function resetMockPatientDashboardState(): void {
  mockNotificationsState = cloneMockData(INITIAL_MOCK_NOTIFICATIONS);
  resetMockPatientAppointmentsState();
}

function assertMockPatientAuth(options?: PatientDashboardRequestOptions): void {
  if (options?.role !== undefined && options.role !== "PATIENT") {
    throw new ApiClientError(
      {
        message: "Patient portal access is restricted to patient accounts.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  const token = options?.token?.trim();
  if (!token) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  if (token.startsWith("mock_hb_token_")) {
    throw new ApiClientError(
      {
        message: "Doctor credentials cannot access Patient Portal data.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  if (
    token.startsWith("mock_hb_patient_") &&
    !extractPatientIdFromMockToken(token)
  ) {
    throw new ApiClientError(
      {
        message: "Invalid or expired mock patient session.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
}

function buildMinimalDemoPdfBlob(prescription: PatientDashboardPrescription): Blob {
  const safeDiagnosis = prescription.diagnosis.replace(/[()\\]/g, "");
  const safeDoctor = (prescription.doctor?.fullName ?? "HealBytes Doctor").replace(
    /[()\\]/g,
    ""
  );
  const contentStream = `BT /F1 14 Tf 50 740 Td (HealBytes Demo Prescription #${prescription.id}) Tj 0 -24 Td (Doctor: ${safeDoctor}) Tj 0 -20 Td (Diagnosis: ${safeDiagnosis}) Tj ET`;
  const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length ${contentStream.length} >> stream\n${contentStream}\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000400 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n468\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function createMockDashboardSnapshot(
  scenario: PatientDashboardMockScenario = "populated"
): PatientDashboardSnapshot {
  const fetchedAt = "2026-12-01T08:00:00.000Z";

  if (scenario === "empty") {
    return {
      appointments: { status: "fulfilled", data: [], error: null },
      medicalRecords: { status: "fulfilled", data: [], error: null },
      prescriptions: { status: "fulfilled", data: [], error: null },
      notifications: { status: "fulfilled", data: [], error: null },
      payments: { status: "fulfilled", data: [], error: null },
      conversations: { status: "fulfilled", data: [], error: null },
      fetchedAt,
    };
  }

  if (scenario === "partial_error") {
    return {
      appointments: {
        status: "fulfilled",
        data: getMockPatientAppointments(),
        error: null,
      },
      medicalRecords: {
        status: "rejected",
        data: null,
        error: {
          message: "Unable to load medical records right now.",
          statusCode: 503,
          code: "MOCK_SECTION_UNAVAILABLE",
        },
      },
      prescriptions: {
        status: "fulfilled",
        data: cloneMockData(MOCK_PRESCRIPTIONS),
        error: null,
      },
      notifications: {
        status: "fulfilled",
        data: cloneMockData(mockNotificationsState),
        error: null,
      },
      payments: {
        status: "rejected",
        data: null,
        error: {
          message: "Payment history service temporarily unavailable.",
          statusCode: 503,
          code: "MOCK_SECTION_UNAVAILABLE",
        },
      },
      conversations: {
        status: "fulfilled",
        data: cloneMockData(MOCK_CONVERSATIONS),
        error: null,
      },
      fetchedAt,
    };
  }

  return {
    appointments: {
      status: "fulfilled",
      data: getMockPatientAppointments(),
      error: null,
    },
    medicalRecords: {
      status: "fulfilled",
      data: cloneMockData(MOCK_MEDICAL_RECORDS),
      error: null,
    },
    prescriptions: {
      status: "fulfilled",
      data: cloneMockData(MOCK_PRESCRIPTIONS),
      error: null,
    },
    notifications: {
      status: "fulfilled",
      data: cloneMockData(mockNotificationsState),
      error: null,
    },
    payments: {
      status: "fulfilled",
      data: cloneMockData(MOCK_PAYMENTS),
      error: null,
    },
    conversations: {
      status: "fulfilled",
      data: cloneMockData(MOCK_CONVERSATIONS),
      error: null,
    },
    fetchedAt,
  };
}

export const mockPatientDashboardAdapter: PatientDashboardAdapter = {
  async getDashboardSnapshot(
    options?: PatientDashboardRequestOptions
  ): Promise<PatientDashboardSnapshot> {
    assertMockPatientAuth(options);
    await mockPatientDelay(220);
    return createMockDashboardSnapshot(options?.mockScenario ?? "populated");
  },

  async getAppointments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardAppointment[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty" ? [] : getMockPatientAppointments();
    return { success: true, data };
  },

  async getMedicalRecords(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardMedicalRecord[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty"
        ? []
        : cloneMockData(MOCK_MEDICAL_RECORDS);
    return { success: true, data };
  },

  async getPrescriptions(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardPrescription[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty"
        ? []
        : cloneMockData(MOCK_PRESCRIPTIONS);
    return { success: true, data };
  },

  async getNotifications(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty"
        ? []
        : cloneMockData(mockNotificationsState);
    return { success: true, data };
  },

  async markNotificationAsRead(
    notificationId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(120);

    const idx = mockNotificationsState.findIndex(
      (item) => item.id === notificationId
    );
    if (idx === -1) {
      throw new ApiClientError(
        {
          message: "Notification not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const updated: PatientNotification = {
      ...mockNotificationsState[idx],
      isRead: true,
    };
    mockNotificationsState[idx] = updated;

    return {
      success: true,
      message: "Notification marked as read.",
      data: structuredClone(updated),
    };
  },

  async markAllNotificationsAsRead(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<null>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);

    let updatedCount = 0;
    mockNotificationsState = mockNotificationsState.map((item) => {
      if (!item.isRead) {
        updatedCount += 1;
        return { ...item, isRead: true };
      }
      return item;
    });

    return {
      success: true,
      message: `Marked ${updatedCount} notification(s) as read.`,
      data: null,
    };
  },

  async downloadPrescriptionPdf(
    prescriptionId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<PrescriptionPdfDownloadResult> {
    assertMockPatientAuth(options);
    await mockPatientDelay(180);

    const matched = MOCK_PRESCRIPTIONS.find((rx) => rx.id === prescriptionId);
    if (!matched) {
      throw new ApiClientError(
        {
          message: "Prescription not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    return {
      blob: buildMinimalDemoPdfBlob(matched),
      filename: `healbytes-prescription-${prescriptionId}.pdf`,
    };
  },

  async getPayments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientPayment[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty" ? [] : cloneMockData(MOCK_PAYMENTS);
    return { success: true, data };
  },

  async getConversations(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientConversationPreview[]>> {
    assertMockPatientAuth(options);
    await mockPatientDelay(150);
    const data =
      options?.mockScenario === "empty"
        ? []
        : cloneMockData(MOCK_CONVERSATIONS);
    return { success: true, data };
  },
};
