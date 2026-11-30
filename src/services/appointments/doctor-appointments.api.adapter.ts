import { apiClient } from "@/services/api/client";
import type {
  ApiResponse,
  AppointmentActionResult,
  AppointmentNotificationEvent,
  CancelAppointmentRequest,
  DoctorAppointment,
  DoctorAppointmentsAdapter,
  DoctorAvailabilityConfig,
  ListDoctorAppointmentsParams,
  RejectAppointmentRequest,
  RescheduleAppointmentRequest,
} from "@/types";

/**
 * Isolated backend endpoint contract awaiting final alignment with Member 3.
 * Update only these routes and payload adapters when the backend API is ready.
 */
export const APPOINTMENTS_ENDPOINTS = {
  list: "/doctors/me/appointments",
  detail: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}`,
  approve: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/approve`,
  reject: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/reject`,
  reschedule: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
  start: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/start`,
  complete: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/complete`,
  cancel: (appointmentId: string) =>
    `/doctors/me/appointments/${encodeURIComponent(appointmentId)}/cancel`,
  notificationDispatch: "/notifications/appointments",
} as const;

/**
 * Isolated integration hook for Member 3's notification/email service.
 * When the live backend handles notifications asynchronously inside appointment
 * mutations, this hook can be a no-op or call `notificationDispatch`.
 */
export async function dispatchAppointmentNotification(
  event: AppointmentNotificationEvent,
  token?: string
): Promise<boolean> {
  try {
    await apiClient.post<ApiResponse<null>>(
      APPOINTMENTS_ENDPOINTS.notificationDispatch,
      event,
      { token }
    );
    return true;
  } catch {
    return false;
  }
}

export const apiDoctorAppointmentsAdapter: DoctorAppointmentsAdapter = {
  listAppointments: (params?: ListDoctorAppointmentsParams, token?: string) =>
    apiClient.get<ApiResponse<DoctorAppointment[]>>(
      APPOINTMENTS_ENDPOINTS.list,
      {
        params: params ? { ...params } : undefined,
        token,
      }
    ),

  getAppointmentById: (appointmentId: string, token?: string) =>
    apiClient.get<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.detail(appointmentId),
      { token }
    ),

  approveAppointment: async (
    appointmentId: string,
    _availability?: DoctorAvailabilityConfig | null,
    token?: string
  ) => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.approve(appointmentId),
      undefined,
      { token }
    );
    const notificationDispatched = await dispatchAppointmentNotification(
      {
        appointmentId: response.data.id,
        patientId: response.data.patientId,
        eventType: "approved",
      },
      token
    );

    return {
      success: true,
      message: response.message || "Appointment approved.",
      data: {
        appointment: response.data,
        notificationDispatched,
        notificationNotice: notificationDispatched
          ? "Patient approval notification triggered."
          : "Appointment approved. Notification delivery pending backend listener.",
      },
    };
  },

  rejectAppointment: async (
    appointmentId: string,
    payload: RejectAppointmentRequest,
    token?: string
  ) => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.reject(appointmentId),
      payload,
      { token }
    );
    const notificationDispatched = await dispatchAppointmentNotification(
      {
        appointmentId: response.data.id,
        patientId: response.data.patientId,
        eventType: "rejected",
        reason: payload.reason,
      },
      token
    );

    return {
      success: true,
      message: response.message || "Appointment request rejected.",
      data: {
        appointment: response.data,
        notificationDispatched,
        notificationNotice: notificationDispatched
          ? "Patient rejection notification triggered."
          : "Appointment rejected. Notification delivery pending backend listener.",
      },
    };
  },

  requestReschedule: async (
    appointmentId: string,
    payload: RescheduleAppointmentRequest,
    _availability?: DoctorAvailabilityConfig | null,
    token?: string
  ) => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.reschedule(appointmentId),
      payload,
      { token }
    );
    const notificationDispatched = await dispatchAppointmentNotification(
      {
        appointmentId: response.data.id,
        patientId: response.data.patientId,
        eventType: "reschedule_requested",
        proposedAt: payload.proposedAt,
        reason: payload.reason,
      },
      token
    );

    return {
      success: true,
      message: response.message || "Reschedule request sent.",
      data: {
        appointment: response.data,
        notificationDispatched,
        notificationNotice: notificationDispatched
          ? "Patient reschedule proposal notification triggered."
          : "Reschedule requested. Notification delivery pending backend listener.",
      },
    };
  },

  startConsultation: async (appointmentId: string, token?: string) => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.start(appointmentId),
      undefined,
      { token }
    );

    return {
      success: true,
      message: response.message || "Virtual consultation started.",
      data: {
        appointment: response.data,
        notificationDispatched: false,
        notificationNotice: "Consultation marked in progress.",
      },
    };
  },

  completeAppointment: async (appointmentId: string, token?: string) => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.complete(appointmentId),
      undefined,
      { token }
    );
    const notificationDispatched = await dispatchAppointmentNotification(
      {
        appointmentId: response.data.id,
        patientId: response.data.patientId,
        eventType: "completed",
      },
      token
    );

    return {
      success: true,
      message: response.message || "Appointment marked as completed.",
      data: {
        appointment: response.data,
        notificationDispatched,
        notificationNotice: notificationDispatched
          ? "Completion summary notification triggered."
          : "Appointment completed.",
      },
    };
  },

  cancelAppointment: async (
    appointmentId: string,
    payload: CancelAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> => {
    const response = await apiClient.patch<ApiResponse<DoctorAppointment>>(
      APPOINTMENTS_ENDPOINTS.cancel(appointmentId),
      payload,
      { token }
    );
    const notificationDispatched = await dispatchAppointmentNotification(
      {
        appointmentId: response.data.id,
        patientId: response.data.patientId,
        eventType: "cancelled",
        reason: payload.reason,
      },
      token
    );

    return {
      success: true,
      message: response.message || "Appointment cancelled.",
      data: {
        appointment: response.data,
        notificationDispatched,
        notificationNotice: notificationDispatched
          ? "Patient cancellation notification triggered."
          : "Appointment cancelled. Notification delivery pending backend listener.",
      },
    };
  },
};
