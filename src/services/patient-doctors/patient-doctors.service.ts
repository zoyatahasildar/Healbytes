import { env } from "@/lib/env";
import type {
  ApiResponse,
  PatientDoctorAvailableSlot,
  PatientDoctorAvailableSlotsParams,
  PatientDoctorListParams,
  PatientDoctorSearchParams,
  PatientDoctorSummary,
} from "@/types";
import type {
  PatientDoctorsAdapter,
  PatientDoctorsRequestOptions,
} from "./patient-doctors.adapter";
import { apiPatientDoctorsAdapter } from "./patient-doctors.api.adapter";
import { mockPatientDoctorsAdapter } from "./patient-doctors.mock.adapter";

const activePatientDoctorsAdapter: PatientDoctorsAdapter = env.useMockAuth
  ? mockPatientDoctorsAdapter
  : apiPatientDoctorsAdapter;

/**
 * Active public doctor discovery service facade.
 * Delegates to mock or live API adapter without requiring patient authentication.
 */
export const patientDoctorsService: PatientDoctorsAdapter = {
  async listDoctors(
    params?: PatientDoctorListParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    return activePatientDoctorsAdapter.listDoctors(params, options);
  },

  async searchDoctors(
    params?: PatientDoctorSearchParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>> {
    return activePatientDoctorsAdapter.searchDoctors(params, options);
  },

  async getDoctorById(
    doctorId: number,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>> {
    return activePatientDoctorsAdapter.getDoctorById(doctorId, options);
  },

  async getDoctorAvailableSlots(
    doctorId: number,
    params?: PatientDoctorAvailableSlotsParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>> {
    return activePatientDoctorsAdapter.getDoctorAvailableSlots(
      doctorId,
      params,
      options
    );
  },
};

export type {
  PatientDoctorsAdapter,
  PatientDoctorsRequestOptions,
} from "./patient-doctors.adapter";
