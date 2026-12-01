import { env } from "@/lib/env";
import { ApiClientError } from "@/services/api/client";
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
  PatientDashboardRequestOptions,
  PrescriptionPdfDownloadResult,
} from "./patient-dashboard.adapter";
import { apiPatientDashboardAdapter } from "./patient-dashboard.api.adapter";
import { mockPatientDashboardAdapter } from "./patient-dashboard.mock.adapter";

function assertPatientRoleExpectation(
  options?: PatientDashboardRequestOptions
): void {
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
}

const activePatientDashboardAdapter: PatientDashboardAdapter = env.useMockAuth
  ? mockPatientDashboardAdapter
  : apiPatientDashboardAdapter;

/**
 * Active patient dashboard service facade.
 * Adapter selection follows `env.useMockAuth` (`NEXT_PUBLIC_USE_MOCK_AUTH=false` for live API).
 */
export const patientDashboardService: PatientDashboardAdapter = {
  async getDashboardSnapshot(
    options?: PatientDashboardRequestOptions
  ): Promise<PatientDashboardSnapshot> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getDashboardSnapshot(options);
  },

  async getAppointments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardAppointment[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getAppointments(options);
  },

  async getMedicalRecords(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardMedicalRecord[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getMedicalRecords(options);
  },

  async getPrescriptions(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientDashboardPrescription[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getPrescriptions(options);
  },

  async getNotifications(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getNotifications(options);
  },

  async markNotificationAsRead(
    notificationId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientNotification>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.markNotificationAsRead(
      notificationId,
      options
    );
  },

  async markAllNotificationsAsRead(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<null>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.markAllNotificationsAsRead(options);
  },

  async downloadPrescriptionPdf(
    prescriptionId: number,
    options?: PatientDashboardRequestOptions
  ): Promise<PrescriptionPdfDownloadResult> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.downloadPrescriptionPdf(
      prescriptionId,
      options
    );
  },

  async getPayments(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientPayment[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getPayments(options);
  },

  async getConversations(
    options?: PatientDashboardRequestOptions
  ): Promise<ApiResponse<PatientConversationPreview[]>> {
    assertPatientRoleExpectation(options);
    return activePatientDashboardAdapter.getConversations(options);
  },
};

export type {
  PatientDashboardAdapter,
  PatientDashboardMockScenario,
  PatientDashboardRequestOptions,
  PrescriptionPdfDownloadResult,
} from "./patient-dashboard.adapter";
export {
  createMockDashboardSnapshot,
  resetMockPatientDashboardState,
} from "./patient-dashboard.mock.adapter";
