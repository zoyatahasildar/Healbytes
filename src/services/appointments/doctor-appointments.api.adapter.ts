import {
  filterDoctorAppointments,
  isValidMeetingUrl,
} from "@/lib/doctor-appointments.validators";
import {
  fromBackendTimeString,
  parseTimeToMinutes,
  toBackendTimeString,
} from "@/lib/doctor-availability.validators";
import {
  ApiClientError,
  apiClient,
  getConfiguredAccessToken,
} from "@/services/api/client";
import type {
  ApiResponse,
  AppointmentActionResult,
  AppointmentStatus,
  CancelAppointmentRequest,
  ConsultationMode,
  DoctorAppointment,
  DoctorAppointmentsAdapter,
  DoctorAvailabilityConfig,
  ListDoctorAppointmentsParams,
  RejectAppointmentRequest,
  RescheduleAppointmentRequest,
} from "@/types";

export const APPOINTMENTS_ENDPOINTS = {
  list: "/doctors/me/appointments",
  pending: "/doctors/me/appointments/pending",
  detail: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}`,
  approve: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/approve`,
  reject: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/reject`,
  cancel: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
  reschedule: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
  complete: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/complete`,
  start: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/start`,
  meetingLink: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/meeting-link`,
  notes: (appointmentId: string) =>
    `/appointments/${encodeURIComponent(appointmentId)}/notes`,
  consultations: "/doctors/me/consultations",
} as const;

type BackendAppointmentStatus =
  | "PENDING"
  | "APPROVED"
  | "IN_PROGRESS"
  | "REJECTED"
  | "RESCHEDULE_REQUESTED"
  | "RESCHEDULED"
  | "CANCELLED"
  | "COMPLETED";

type BackendConsultationType = "IN_PERSON" | "VIRTUAL";

interface BackendAppointmentParticipant {
  id: number;
  full_name: string;
  email: string;
  phone: string;
}

interface BackendAppointmentResponse {
  id: number;
  patient_id: number;
  doctor_id: number;
  availability_slot_id?: number | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  consultation_type: BackendConsultationType;
  status: BackendAppointmentStatus;
  reason_for_visit?: string | null;
  meeting_link?: string | null;
  rejection_reason?: string | null;
  reschedule_requested_date?: string | null;
  reschedule_requested_time?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  consultation_notes?: string | null;
  clinical_assessment?: string | null;
  patient?: BackendAppointmentParticipant | null;
  doctor?: BackendAppointmentParticipant | null;
  created_at: string;
  updated_at: string;
}

const STATUS_MAP: Record<BackendAppointmentStatus, AppointmentStatus> = {
  PENDING: "scheduled",
  APPROVED: "confirmed",
  IN_PROGRESS: "in_progress",
  REJECTED: "rejected",
  RESCHEDULE_REQUESTED: "reschedule_requested",
  RESCHEDULED: "rescheduled",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
};

const MODE_MAP: Record<BackendConsultationType, ConsultationMode> = {
  VIRTUAL: "video",
  IN_PERSON: "in_person",
};

function requireToken(token?: string): string {
  const activeToken = token ?? getConfiguredAccessToken() ?? undefined;
  if (!activeToken) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return activeToken;
}

function mapBackendAppointment(
  appt: BackendAppointmentResponse
): DoctorAppointment {
  const mappedStatus = STATUS_MAP[appt.status] ?? "scheduled";
  const mappedMode = MODE_MAP[appt.consultation_type] ?? "in_person";
  const startTime = fromBackendTimeString(appt.start_time);
  const endTime = fromBackendTimeString(appt.end_time);

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const durationMinutes =
    startMin !== null && endMin !== null && endMin > startMin
      ? endMin - startMin
      : 30;

  const scheduledAt = `${appt.appointment_date}T${toBackendTimeString(startTime)}`;
  const proposedRescheduleAt =
    appt.reschedule_requested_date && appt.reschedule_requested_time
      ? `${appt.reschedule_requested_date}T${toBackendTimeString(
          fromBackendTimeString(appt.reschedule_requested_time)
        )}`
      : undefined;

  const patientName =
    appt.patient?.full_name?.trim() || `Patient #${appt.patient_id}`;
  const validMeetingUrl =
    appt.meeting_link && isValidMeetingUrl(appt.meeting_link)
      ? appt.meeting_link.trim()
      : undefined;

  const historyActor: "patient" | "doctor" | "system" =
    mappedStatus === "scheduled"
      ? "patient"
      : mappedStatus === "cancelled" || mappedStatus === "reschedule_requested"
        ? "system"
        : "doctor";

  return {
    id: String(appt.id),
    patientId: String(appt.patient_id),
    patientName,
    scheduledAt,
    durationMinutes,
    mode: mappedMode,
    status: mappedStatus,
    reason: appt.reason_for_visit?.trim() || undefined,
    availabilitySlotId:
      appt.availability_slot_id !== null && appt.availability_slot_id !== undefined
        ? String(appt.availability_slot_id)
        : undefined,
    appointmentDate: appt.appointment_date,
    startTime,
    endTime,
    patient: {
      id: String(appt.patient?.id ?? appt.patient_id),
      fullName: patientName,
      phoneNumber: appt.patient?.phone?.trim() || undefined,
    },
    meetingUrl: validMeetingUrl,
    proposedRescheduleAt,
    statusReason: appt.rejection_reason?.trim() || undefined,
    startedAt: appt.started_at ?? undefined,
    completedAt: appt.completed_at ?? undefined,
    consultationNotes: appt.consultation_notes?.trim() || undefined,
    clinicalAssessment: appt.clinical_assessment?.trim() || undefined,
    authorizedRecords: [],
    statusHistory: [
      {
        id: `status_${appt.id}_${appt.status}`,
        fromStatus: null,
        toStatus: mappedStatus,
        changedAt: appt.updated_at || appt.created_at,
        actor: historyActor,
        note: appt.rejection_reason?.trim() || undefined,
      },
    ],
    createdAt: appt.created_at,
    updatedAt: appt.updated_at,
  };
}

function parseRescheduleDateAndTime(proposedAt: string): {
  date: string;
  time: string;
} {
  const trimmed = proposedAt.trim();
  const naiveMatch =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (naiveMatch) {
    return {
      date: naiveMatch[1],
      time: `${naiveMatch[2]}:${naiveMatch[3] ?? "00"}`,
    };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiClientError(
      {
        message: "Enter a valid reschedule date and time.",
        code: "VALIDATION_ERROR",
        statusCode: 422,
      },
      422
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`,
    time: `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:00`,
  };
}

export const apiDoctorAppointmentsAdapter: DoctorAppointmentsAdapter = {
  async listAppointments(
    params?: ListDoctorAppointmentsParams,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>> {
    const activeToken = requireToken(token);
    const usePendingEndpoint =
      params?.filter === "pending" && !params?.date && !params?.search;

    const rawList = await apiClient.get<BackendAppointmentResponse[]>(
      usePendingEndpoint
        ? APPOINTMENTS_ENDPOINTS.pending
        : APPOINTMENTS_ENDPOINTS.list,
      { token: activeToken }
    );

    const mapped = rawList.map(mapBackendAppointment);
    const filtered = params
      ? filterDoctorAppointments(mapped, {
          filter: params.filter,
          date: params.date,
          search: params.search,
        })
      : mapped;

    return {
      success: true,
      data: filtered,
    };
  },

  async listPendingAppointments(
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>> {
    const activeToken = requireToken(token);
    const rawList = await apiClient.get<BackendAppointmentResponse[]>(
      APPOINTMENTS_ENDPOINTS.pending,
      { token: activeToken }
    );

    return {
      success: true,
      data: rawList.map(mapBackendAppointment),
    };
  },

  async getAppointmentById(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.detail(appointmentId),
      { token: activeToken }
    );

    return {
      success: true,
      data: mapBackendAppointment(raw),
    };
  },

  async approveAppointment(
    appointmentId: string,
    _availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.approve(appointmentId),
      undefined,
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Appointment approved.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          appointment.mode === "video" && appointment.meetingUrl
            ? "Appointment approved with virtual meeting link. Patient notified."
            : "Appointment approved. Patient notification triggered.",
      },
    };
  },

  async rejectAppointment(
    appointmentId: string,
    payload: RejectAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.reject(appointmentId),
      {
        rejection_reason: payload.reason?.trim() || null,
      },
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Appointment request rejected.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          "Appointment request rejected. Patient notification triggered.",
      },
    };
  },

  async requestReschedule(
    appointmentId: string,
    payload: RescheduleAppointmentRequest,
    _availability?: DoctorAvailabilityConfig | null,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const body: Record<string, unknown> = {
      reason: payload.reason?.trim() || null,
    };

    if (payload.newSlotId && payload.newSlotId.trim()) {
      const numericSlotId = Number(payload.newSlotId.trim());
      if (!Number.isInteger(numericSlotId) || numericSlotId <= 0) {
        throw new ApiClientError(
          {
            message: "Invalid availability slot selected for rescheduling.",
            code: "VALIDATION_ERROR",
            statusCode: 422,
          },
          422
        );
      }
      body.new_slot_id = numericSlotId;
    } else {
      const { date, time } = parseRescheduleDateAndTime(payload.proposedAt);
      body.reschedule_requested_date = date;
      body.reschedule_requested_time = time;
    }

    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.reschedule(appointmentId),
      body,
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Appointment rescheduled.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          "Appointment schedule updated. Patient notification triggered.",
      },
    };
  },

  async startConsultation(
    appointmentId: string,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.start(appointmentId),
      undefined,
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Consultation started.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          "Consultation marked in progress. Patient notification triggered.",
      },
    };
  },

  async completeAppointment(
    appointmentId: string,
    token?: string,
    notes?: { consultationNotes?: string; clinicalAssessment?: string }
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.complete(appointmentId),
      notes
        ? {
            consultation_notes: notes.consultationNotes?.trim() || null,
            clinical_assessment: notes.clinicalAssessment?.trim() || null,
          }
        : undefined,
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Appointment marked as completed.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          "Appointment marked as completed. Patient notified.",
      },
    };
  },

  async listConsultations(
    token?: string
  ): Promise<ApiResponse<DoctorAppointment[]>> {
    const activeToken = requireToken(token);
    const rawList = await apiClient.get<BackendAppointmentResponse[]>(
      APPOINTMENTS_ENDPOINTS.consultations,
      { token: activeToken }
    );
    return {
      success: true,
      data: rawList.map(mapBackendAppointment),
    };
  },

  async updateMeetingLink(
    appointmentId: string,
    meetingLink: string,
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.patch<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.meetingLink(appointmentId),
      { meeting_link: meetingLink.trim() },
      { token: activeToken }
    );
    return {
      success: true,
      message: "Virtual meeting link updated.",
      data: mapBackendAppointment(raw),
    };
  },

  async updateConsultationNotes(
    appointmentId: string,
    notes: { consultationNotes?: string; clinicalAssessment?: string },
    token?: string
  ): Promise<ApiResponse<DoctorAppointment>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.patch<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.notes(appointmentId),
      {
        consultation_notes: notes.consultationNotes?.trim() || null,
        clinical_assessment: notes.clinicalAssessment?.trim() || null,
      },
      { token: activeToken }
    );
    return {
      success: true,
      message: "Consultation notes saved.",
      data: mapBackendAppointment(raw),
    };
  },

  async cancelAppointment(
    appointmentId: string,
    payload: CancelAppointmentRequest,
    token?: string
  ): Promise<ApiResponse<AppointmentActionResult>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendAppointmentResponse>(
      APPOINTMENTS_ENDPOINTS.cancel(appointmentId),
      {
        reason: payload.reason?.trim() || null,
      },
      { token: activeToken }
    );
    const appointment = mapBackendAppointment(raw);

    return {
      success: true,
      message: "Appointment cancelled.",
      data: {
        appointment,
        notificationDispatched: true,
        notificationNotice:
          "Appointment cancelled. Patient notification triggered.",
      },
    };
  },
};
