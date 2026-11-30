import { ApiClientError } from "@/services/api/client";
import {
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
  writeMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import type {
  ApiResponse,
  DoctorProfile,
  UpdateDoctorProfileRequest,
} from "@/types";
import type { DoctorProfileAdapter } from "./profile.adapter";

function findAccountIndex(token?: string) {
  const doctorId = extractDoctorIdFromMockToken(token);
  const accounts = readMockDoctorAccounts();
  const index = accounts.findIndex((item) => item.profile.id === doctorId);

  if (index === -1) {
    throw new ApiClientError(
      {
        message: "Your session has expired. Please sign in again.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  return { accounts, index };
}

/**
 * TEMPORARY MOCK ADAPTER:
 * Persists profile edits locally until Member 3 connects the live backend API.
 */
export const mockDoctorProfileAdapter: DoctorProfileAdapter = {
  async getProfile(token?: string): Promise<ApiResponse<DoctorProfile>> {
    await mockDelay(250);
    const { accounts, index } = findAccountIndex(token);

    return {
      success: true,
      data: accounts[index].profile,
    };
  },

  async updateProfile(
    payload: UpdateDoctorProfileRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>> {
    await mockDelay(450);
    const { accounts, index } = findAccountIndex(token);

    const updatedProfile: DoctorProfile = {
      ...accounts[index].profile,
      fullName: payload.fullName.trim(),
      phoneNumber: payload.phoneNumber.trim(),
      specialization: payload.specialization.trim(),
      qualifications: payload.qualifications.trim(),
      licenseNumber: payload.licenseNumber.trim(),
      hospitalAffiliation: payload.hospitalAffiliation?.trim() || undefined,
      yearsOfExperience: payload.yearsOfExperience,
      consultationFee: payload.consultationFee,
      bio: payload.bio.trim(),
      isAvailable: payload.isAvailable,
      isProfileComplete: true,
    };

    accounts[index] = {
      ...accounts[index],
      profile: updatedProfile,
    };
    writeMockDoctorAccounts(accounts);

    return {
      success: true,
      message: "Doctor profile updated successfully.",
      data: updatedProfile,
    };
  },

  async setAvailability(
    isAvailable: boolean,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>> {
    await mockDelay(300);
    const { accounts, index } = findAccountIndex(token);

    const updatedProfile: DoctorProfile = {
      ...accounts[index].profile,
      isAvailable,
    };

    accounts[index] = {
      ...accounts[index],
      profile: updatedProfile,
    };
    writeMockDoctorAccounts(accounts);

    return {
      success: true,
      message: isAvailable
        ? "Status updated: Accepting consultations."
        : "Status updated: Consultation availability paused.",
      data: updatedProfile,
    };
  },
};
