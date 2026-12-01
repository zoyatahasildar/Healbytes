import {
  DOCTOR_LIST_DEFAULT_LIMIT,
  DOCTOR_LIST_DEFAULT_SKIP,
  isPositiveIntegerId,
  normalizeDoctorSearchParams,
  serializeAvailableSlotsQueryParams,
  serializeDoctorListQueryParams,
  serializeDoctorSearchQueryParams,
} from "@/lib/patient-doctors.helpers";
import { ApiClientError } from "@/services/api/client";
import {
  getMockDoctorSlots,
  getMockDoctorSummaries,
  getMockDoctorSummaryById,
  mockPatientDelay,
} from "@/services/mock/mockPatientStore";
import type {
  ApiResponse,
  PatientDoctorAvailableSlot,
  PatientDoctorAvailableSlotsParams,
  PatientDoctorListParams,
  PatientDoctorSearchParams,
  PatientDoctorSummary,
} from "@/types";
import type { PatientDoctorsAdapter } from "./patient-doctors.adapter";

function assertPositiveDoctorId(doctorId: number): void {
  if (!isPositiveIntegerId(doctorId)) {
    throw new ApiClientError(
      {
        message: "Invalid doctor identifier.",
        code: "INVALID_DOCTOR_ID",
        statusCode: 400,
      },
      400
    );
  }
}

/**
 * ISOLATED MOCK ADAPTER:
 * Reads from the shared `mockPatientStore` so doctor discovery and
 * appointment booking/cancellation remain synchronized in mock mode.
 * Public discovery endpoints do not require patient authentication.
 */
export const mockPatientDoctorsAdapter: PatientDoctorsAdapter = {
  async listDoctors(
    params?: PatientDoctorListParams
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    serializeDoctorListQueryParams(params);
    await mockPatientDelay(120);

    const skip = params?.skip ?? DOCTOR_LIST_DEFAULT_SKIP;
    const limit = params?.limit ?? DOCTOR_LIST_DEFAULT_LIMIT;
    const allDoctors = getMockDoctorSummaries();

    return {
      success: true,
      data: allDoctors.slice(skip, skip + limit),
    };
  },

  async searchDoctors(
    params?: PatientDoctorSearchParams
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    serializeDoctorSearchQueryParams(params);
    const normalized = normalizeDoctorSearchParams(params);
    await mockPatientDelay(120);

    const allDoctors = getMockDoctorSummaries();
    const nameNeedle = normalized.name?.toLowerCase();
    const specNeedle = normalized.specialization?.toLowerCase();

    const filtered = allDoctors.filter((doctor) => {
      if (nameNeedle && !doctor.fullName.toLowerCase().includes(nameNeedle)) {
        return false;
      }
      if (
        specNeedle &&
        !doctor.specialization.toLowerCase().includes(specNeedle)
      ) {
        return false;
      }
      if (
        normalized.minFee !== undefined &&
        doctor.consultationFee < normalized.minFee
      ) {
        return false;
      }
      if (
        normalized.maxFee !== undefined &&
        doctor.consultationFee > normalized.maxFee
      ) {
        return false;
      }
      if (
        normalized.consultationMode !== undefined &&
        !doctor.consultationModes.includes(normalized.consultationMode)
      ) {
        return false;
      }
      if (
        normalized.availableDate !== undefined &&
        !doctor.availableSlots.some(
          (slot) =>
            slot.date === normalized.availableDate &&
            slot.status === "AVAILABLE"
        )
      ) {
        return false;
      }
      return true;
    });

    return {
      success: true,
      data: filtered,
    };
  },

  async getDoctorById(
    doctorId: number
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    assertPositiveDoctorId(doctorId);
    await mockPatientDelay(100);

    const summary = getMockDoctorSummaryById(doctorId);
    if (!summary) {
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
      data: summary,
    };
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    params?: PatientDoctorAvailableSlotsParams
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    assertPositiveDoctorId(doctorId);
    const serialized = serializeAvailableSlotsQueryParams(params);
    await mockPatientDelay(100);

    const summary = getMockDoctorSummaryById(doctorId);
    if (!summary) {
      throw new ApiClientError(
        {
          message: "Doctor not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    const slotDate = serialized.slot_date;
    const slots = getMockDoctorSlots()
      .filter((slot) => {
        if (slot.doctorId !== doctorId || slot.status !== "AVAILABLE") {
          return false;
        }
        if (slotDate && slot.date !== slotDate) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        if (dateCmp !== 0) return dateCmp;
        const timeCmp = a.startTime.localeCompare(b.startTime);
        if (timeCmp !== 0) return timeCmp;
        return a.id - b.id;
      });

    return {
      success: true,
      data: slots,
    };
  },
};
