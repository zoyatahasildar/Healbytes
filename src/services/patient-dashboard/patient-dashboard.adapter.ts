import type {
  ApiResponse,
  HealBytesUserRole,
  PatientConversationPreview,
  PatientDashboardAppointment,
  PatientDashboardMedicalRecord,
  PatientDashboardPrescription,
  PatientDashboardSnapshot,
  PatientNotification,
  PatientPayment,
} from "@/types";

export type PatientDashboardMockScenario =
  | "populated"
  | "empty"
  | "partial_error";

export interface PatientDashboardRequestOptions {
  token?: string;
  role?: HealBytesUserRole;
  /**
   * Optional callback supplied by UI callers to refresh an expired access token
   * consistently with `PatientAuthContext`. Should return the fresh access token
   * or `null` if no refresh token is available.
   */
  refreshAccessToken?: () => Promise<string | null>;
  signal?: AbortSignal;
  /**
   * Mock-only scenario selector for deterministic testing of populated, empty,
   * and partial-failure dashboard states. Ignored by the live API adapter.
   */
  mockScenario?: PatientDashboardMockScenario;
}

export interface PrescriptionPdfDownloadResult {
  blob: Blob;
  filename: string;
}

export interface PatientDashboardAdapter {
  getDashboardSnapshot(
    options?: PatientDashboardRequestOptions
  ): Promise<PatientDashboardSnapshot>;

  getAppointments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardAppointment[]>>;

  getMedicalRecords(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardMedicalRecord[]>>;

  getPrescriptions(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardPrescription[]>>;

  getNotifications(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification[]>>;

  markNotificationAsRead(
    notificationId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification>>;

  markAllNotificationsAsRead(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<null>>;

  downloadPrescriptionPdf(
    prescriptionId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<PrescriptionPdfDownloadResult>;

  getPayments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientPayment[]>>;

  getConversations(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientConversationPreview[]>>;
}
