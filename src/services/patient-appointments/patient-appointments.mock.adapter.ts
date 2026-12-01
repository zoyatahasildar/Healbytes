import {
  canCancelAppointment,
  canRescheduleAppointment,
  sortAppointmentsChronologically,
} from "@/lib/patient-appointments.helpers";
import {
  parseIsoDateOnly,
  UPCOMING_PATIENT_APPOINTMENT_STATUSES,
} from "@/lib/patient-dashboard.helpers";
import {
  isDoctorSlotInPast,
  validateConsultationMode,
} from "@/lib/patient-doctors.helpers";
import { ApiClientError } from "@/services/api/client";
import {
  extractPatientIdFromMockToken,
  getMockDoctorSlots,
  getMockDoctorSummaryById,
  getMockPatientAppointments,
  MOCK_PATIENT_NUMERIC_ID,
  mockPatientDelay,
  setMockDoctorSlots,
  setMockPatientAppointments,
} from "@/services/mock/mockPatientStore";
import { assertPatientRequestAuth } from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  PatientAppointment,
  PatientAppointmentCancelRequest,
  PatientAppointmentCreateRequest,
  PatientAppointmentListParams,
  PatientAppointmentRescheduleRequest,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
} from "@/types";
import type {
  PatientAppointmentsAdapter,
  PatientAppointmentsRequestOptions,
} from "./patient-appointments.adapter";
import {
  buildBackendCancelPayload,
  buildBackendCreateAppointmentPayload,
  buildBackendReschedulePayload,
} from "./patient-appointments.mapper";

function assertMockPatientAppointmentAuth(
  options?: PatientAppointmentsRequestOptions
): void {
  const token = assertPatientRequestAuth(options);

  if (token.startsWith("mock_hb_token_")) {
    throw new ApiClientError(
      {
        message: "Doctor credentials cannot access Patient Portal appointments.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  if (!extractPatientIdFromMockToken(token)) {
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

function assertPositiveIntegerId(
  id: number,
  code: "INVALID_APPOINTMENT_ID" | "INVALID_DOCTOR_ID",
  label: string
): void {
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiClientError(
      {
        message: `Invalid ${label} identifier.`,
        code,
        statusCode: 400,
      },
      400
    );
  }
}

/**
 * ISOLATED MOCK ADAPTER:
 * Reads and mutates the shared mock appointments & doctor slots state so
 * Patient Dashboard and Patient Appointments remain synchronized in mock mode.
 */
export const mockPatientAppointmentsAdapter: PatientAppointmentsAdapter = {
  async listAppointments(
    params?: PatientAppointmentListParams,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment[]>> {
    assertMockPatientAppointmentAuth(options);
    await mockPatientDelay(150);

    const all = getMockPatientAppointments();
    const filtered = params?.status
      ? all.filter((appt) => appt.status === params.status)
      : all;

    // Matches backend `/appointments/my` ordering: date DESC, start_time DESC.
    return {
      success: true,
      data: sortAppointmentsChronologically(filtered, "desc"),
    };
  },

  async getAppointmentById(
    appointmentId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertMockPatientAppointmentAuth(options);
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );
    await mockPatientDelay(120);

    const found = getMockPatientAppointments().find(
      (item) => item.id === appointmentId
    );
    if (!found) {
      throw new ApiClientError(
        {
          message: "Appointment not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    return {
      success: true,
      data: structuredClone(found),
    };
  },

  async createAppointment(
    payload: PatientAppointmentCreateRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertMockPatientAppointmentAuth(options);
    const wirePayload = buildBackendCreateAppointmentPayload(payload);
    await mockPatientDelay(180);

    const doctor = getMockDoctorSummaryById(wirePayload.doctor_id);
    if (!doctor) {
      throw new ApiClientError(
        {
          message: "Doctor not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const modeValidation = validateConsultationMode(
      wirePayload.consultation_type,
      doctor.consultationModes
    );
    if (!modeValidation.valid) {
      throw new ApiClientError(
        {
          message:
            modeValidation.error ||
            `Doctor does not support ${wirePayload.consultation_type} consultations.`,
          code: "BAD_REQUEST",
          statusCode: 400,
        },
        400
      );
    }

    const slots = getMockDoctorSlots();
    const slotIndex = slots.findIndex(
      (slot) =>
        slot.id === wirePayload.availability_slot_id &&
        slot.doctorId === wirePayload.doctor_id
    );
    if (slotIndex === -1) {
      throw new ApiClientError(
        {
          message: "Availability slot not found for this doctor.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const slot = slots[slotIndex];
    if (isDoctorSlotInPast(slot)) {
      throw new ApiClientError(
        {
          message: "Cannot book an appointment in the past.",
          code: "BAD_REQUEST",
          statusCode: 400,
        },
        400
      );
    }

    const appointments = getMockPatientAppointments();
    const patientId = MOCK_PATIENT_NUMERIC_ID;

    const hasDuplicateActive = appointments.some(
      (appt) =>
        appt.patientId === patientId &&
        appt.availabilitySlotId === slot.id &&
        UPCOMING_PATIENT_APPOINTMENT_STATUSES.has(appt.status)
    );
    if (hasDuplicateActive) {
      throw new ApiClientError(
        {
          message: "You already have an active request for this slot.",
          code: "CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    if (slot.status !== "AVAILABLE") {
      throw new ApiClientError(
        {
          message: "Selected slot is no longer available.",
          code: "CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    slots[slotIndex] = { ...slot, status: "REQUESTED" };
    setMockDoctorSlots(slots);

    const now = new Date().toISOString();
    const nextId =
      appointments.reduce((maxId, item) => Math.max(maxId, item.id), 100) + 1;
    const patientParticipant = appointments.find(
      (item) => item.patientId === patientId && item.patient !== null
    )?.patient ?? {
      id: patientId,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    };

    const created: PatientAppointment = {
      id: nextId,
      patientId,
      doctorId: doctor.userId,
      availabilitySlotId: slot.id,
      appointmentDate: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      consultationType: wirePayload.consultation_type,
      status: "PENDING",
      reasonForVisit: wirePayload.reason_for_visit ?? null,
      meetingLink: null,
      rejectionReason: null,
      rescheduleRequestedDate: null,
      rescheduleRequestedTime: null,
      patient: structuredClone(patientParticipant),
      doctor: {
        id: doctor.userId,
        fullName: doctor.fullName,
        email: doctor.email,
        phone: doctor.phone,
      },
      createdAt: now,
      updatedAt: now,
    };

    setMockPatientAppointments([...appointments, created]);

    return {
      success: true,
      message: "Appointment request submitted successfully.",
      data: structuredClone(created),
    };
  },

  async cancelAppointment(
    appointmentId: number,
    payload?: PatientAppointmentCancelRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertMockPatientAppointmentAuth(options);
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );
    const wirePayload = buildBackendCancelPayload(payload);
    await mockPatientDelay(180);

    const appointments = getMockPatientAppointments();
    const index = appointments.findIndex((item) => item.id === appointmentId);
    if (index === -1) {
      throw new ApiClientError(
        {
          message: "Appointment not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const existing = appointments[index];
    if (!canCancelAppointment(existing)) {
      throw new ApiClientError(
        {
          message: `Cannot transition appointment from ${existing.status} to CANCELLED.`,
          code: "CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    if (existing.availabilitySlotId !== null) {
      const slots = getMockDoctorSlots();
      const slotIdx = slots.findIndex(
        (slot) => slot.id === existing.availabilitySlotId
      );
      if (
        slotIdx !== -1 &&
        (slots[slotIdx].status === "REQUESTED" ||
          slots[slotIdx].status === "BOOKED")
      ) {
        slots[slotIdx] = { ...slots[slotIdx], status: "AVAILABLE" };
        setMockDoctorSlots(slots);
      }
    }

    const updated: PatientAppointment = {
      ...existing,
      status: "CANCELLED",
      rejectionReason: wirePayload.reason ?? existing.rejectionReason,
      updatedAt: new Date().toISOString(),
    };

    const nextAppointments = [...appointments];
    nextAppointments[index] = updated;
    setMockPatientAppointments(nextAppointments);

    return {
      success: true,
      message: "Appointment cancelled successfully.",
      data: structuredClone(updated),
    };
  },

  async rescheduleAppointment(
    appointmentId: number,
    payload: PatientAppointmentRescheduleRequest,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientAppointment>> {
    assertMockPatientAppointmentAuth(options);
    assertPositiveIntegerId(
      appointmentId,
      "INVALID_APPOINTMENT_ID",
      "appointment"
    );
    const wirePayload = buildBackendReschedulePayload(payload);
    await mockPatientDelay(200);

    const appointments = getMockPatientAppointments();
    const index = appointments.findIndex((item) => item.id === appointmentId);
    if (index === -1) {
      throw new ApiClientError(
        {
          message: "Appointment not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const existing = appointments[index];
    if (!canRescheduleAppointment(existing)) {
      throw new ApiClientError(
        {
          message: `Cannot transition appointment from ${existing.status} to RESCHEDULE_REQUESTED.`,
          code: "CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    const now = new Date().toISOString();
    let updated: PatientAppointment;

    if (wirePayload.new_slot_id !== undefined) {
      const slots = getMockDoctorSlots();
      const newSlotIdx = slots.findIndex(
        (slot) =>
          slot.id === wirePayload.new_slot_id &&
          slot.doctorId === existing.doctorId
      );

      if (newSlotIdx === -1) {
        throw new ApiClientError(
          {
            message: "New availability slot not found for this doctor.",
            code: "NOT_FOUND",
            statusCode: 404,
          },
          404
        );
      }

      const newSlot = slots[newSlotIdx];
      if (newSlot.status !== "AVAILABLE") {
        throw new ApiClientError(
          {
            message: "Selected new slot is not available.",
            code: "CONFLICT",
            statusCode: 409,
          },
          409
        );
      }

      if (existing.availabilitySlotId !== null) {
        const oldSlotIdx = slots.findIndex(
          (slot) => slot.id === existing.availabilitySlotId
        );
        if (
          oldSlotIdx !== -1 &&
          (slots[oldSlotIdx].status === "REQUESTED" ||
            slots[oldSlotIdx].status === "BOOKED")
        ) {
          slots[oldSlotIdx] = { ...slots[oldSlotIdx], status: "AVAILABLE" };
        }
      }

      slots[newSlotIdx] = { ...newSlot, status: "REQUESTED" };
      setMockDoctorSlots(slots);

      updated = {
        ...existing,
        availabilitySlotId: newSlot.id,
        appointmentDate: newSlot.date,
        startTime: newSlot.startTime,
        endTime: newSlot.endTime,
        rescheduleRequestedDate: newSlot.date,
        rescheduleRequestedTime: newSlot.startTime,
        status: "RESCHEDULE_REQUESTED",
        updatedAt: now,
      };
    } else {
      updated = {
        ...existing,
        rescheduleRequestedDate: wirePayload.reschedule_requested_date ?? null,
        rescheduleRequestedTime: wirePayload.reschedule_requested_time ?? null,
        status: "RESCHEDULE_REQUESTED",
        updatedAt: now,
      };
    }

    const nextAppointments = [...appointments];
    nextAppointments[index] = updated;
    setMockPatientAppointments(nextAppointments);

    return {
      success: true,
      message: "Reschedule request submitted for doctor review.",
      data: structuredClone(updated),
    };
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    slotDate?: string,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    assertMockPatientAppointmentAuth(options);
    assertPositiveIntegerId(doctorId, "INVALID_DOCTOR_ID", "doctor");

    const trimmedDate = slotDate?.trim();
    if (trimmedDate && !parseIsoDateOnly(trimmedDate)) {
      throw new ApiClientError(
        {
          message: "Invalid slot date filter (expected YYYY-MM-DD).",
          code: "VALIDATION_ERROR",
          statusCode: 422,
          details: {
            slot_date: ["Invalid slot date filter (expected YYYY-MM-DD)."],
          },
        },
        422
      );
    }

    await mockPatientDelay(120);

    const doctor = getMockDoctorSummaryById(doctorId);
    if (!doctor) {
      throw new ApiClientError(
        {
          message: "Doctor not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const slots = getMockDoctorSlots()
      .filter(
        (slot) =>
          slot.doctorId === doctorId &&
          slot.status === "AVAILABLE" &&
          (!trimmedDate || slot.date === trimmedDate)
      )
      .sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
      });

    return {
      success: true,
      data: slots,
    };
  },

  async getDoctorSummary(
    doctorId: number,
    options?: PatientAppointmentsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    assertMockPatientAppointmentAuth(options);
    assertPositiveIntegerId(doctorId, "INVALID_DOCTOR_ID", "doctor");
    await mockPatientDelay(120);

    const doctor = getMockDoctorSummaryById(doctorId);
    if (!doctor) {
      throw new ApiClientError(
        {
          message: "Doctor not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    return {
      success: true,
      data: doctor,
    };
  },
};
