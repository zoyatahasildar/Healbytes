import type {
  ApiResponse,
  PatientDoctorAvailableSlot,
  PatientDoctorAvailableSlotsParams,
  PatientDoctorListParams,
  PatientDoctorSearchParams,
  PatientDoctorSummary,
} from "@/types";

export interface PatientDoctorsRequestOptions {
  signal?: AbortSignal;
}

export interface PatientDoctorsAdapter {
  listDoctors(
    params?: PatientDoctorListParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>>;

  searchDoctors(
    params?: PatientDoctorSearchParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary[]>>;

  getDoctorById(
    doctorId: number,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorSummary>>;

  getDoctorAvailableSlots(
    doctorId: number,
    params?: PatientDoctorAvailableSlotsParams,
    options?: PatientDoctorsRequestOptions
  ): Promise<ApiResponse<PatientDoctorAvailableSlot[]>>;
}
