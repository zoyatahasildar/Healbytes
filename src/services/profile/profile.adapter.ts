import type {
  ApiResponse,
  DoctorProfile,
  UpdateDoctorProfileRequest,
} from "@/types";

/**
 * Contract for doctor profile management operations.
 * Implemented by both the temporary mock adapter and Member 3's live API adapter.
 */
export interface DoctorProfileAdapter {
  getProfile(token?: string): Promise<ApiResponse<DoctorProfile>>;

  updateProfile(
    payload: UpdateDoctorProfileRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>>;

  setAvailability(
    isAvailable: boolean,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>>;
}
