import { ApiClientError } from "@/services/api/client";
import {
  createMockDoctorToken,
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
  writeMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import type {
  ApiResponse,
  DoctorAuthSession,
  DoctorLoginRequest,
  DoctorProfile,
  DoctorProfileSetupRequest,
  DoctorRegisterRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
} from "@/types";
import type { DoctorAuthAdapter } from "./auth.adapter";

/**
 * TEMPORARY MOCK ADAPTER:
 * Used strictly for frontend UI testing until Member 3's backend auth endpoints are ready.
 */
export const mockDoctorAuthAdapter: DoctorAuthAdapter = {
  async login(
    payload: DoctorLoginRequest
  ): Promise<ApiResponse<DoctorAuthSession>> {
    await mockDelay(450);
    const accounts = readMockDoctorAccounts();
    const normalizedEmail = payload.email.trim().toLowerCase();

    const matched = accounts.find(
      (record) => record.profile.email.toLowerCase() === normalizedEmail
    );

    if (!matched || matched.password !== payload.password) {
      throw new ApiClientError(
        {
          message:
            "Invalid email or password. Use the demo credentials or register a new doctor account.",
          code: "INVALID_CREDENTIALS",
          statusCode: 401,
        },
        401
      );
    }

    return {
      success: true,
      message: "Signed in successfully.",
      data: {
        accessToken: createMockDoctorToken(matched.profile.id),
        doctor: matched.profile,
        requiresProfileSetup: !matched.profile.isProfileComplete,
      },
    };
  },

  async register(
    payload: DoctorRegisterRequest
  ): Promise<ApiResponse<DoctorAuthSession>> {
    await mockDelay(550);
    const accounts = readMockDoctorAccounts();
    const normalizedEmail = payload.email.trim().toLowerCase();

    const existing = accounts.find(
      (record) => record.profile.email.toLowerCase() === normalizedEmail
    );

    if (existing) {
      throw new ApiClientError(
        {
          message: "An account with this email address already exists.",
          code: "EMAIL_ALREADY_EXISTS",
          statusCode: 409,
        },
        409
      );
    }

    const newProfile: DoctorProfile = {
      id: `doc_${Date.now()}`,
      fullName: payload.fullName.trim(),
      email: normalizedEmail,
      phoneNumber: payload.phoneNumber.trim(),
      specialization: payload.specialization.trim(),
      qualifications: payload.qualifications.trim(),
      yearsOfExperience: payload.yearsOfExperience,
      consultationFee: payload.consultationFee,
      bio: payload.bio.trim(),
      isAvailable: false,
      isVerified: false,
      isProfileComplete: false,
    };

    const updated = [
      ...accounts,
      { password: payload.password, profile: newProfile },
    ];
    writeMockDoctorAccounts(updated);

    return {
      success: true,
      message:
        "Doctor account created. Complete your clinical profile setup to continue.",
      data: {
        accessToken: createMockDoctorToken(newProfile.id),
        doctor: newProfile,
        requiresProfileSetup: true,
      },
    };
  },

  async forgotPassword(
    payload: ForgotPasswordRequest
  ): Promise<ApiResponse<ForgotPasswordResponse>> {
    await mockDelay(450);
    const normalizedEmail = payload.email.trim().toLowerCase();

    return {
      success: true,
      message:
        "If an account exists for this email address, password reset instructions have been sent.",
      data: {
        email: normalizedEmail,
        sentAt: new Date().toISOString(),
      },
    };
  },

  async completeProfileSetup(
    payload: DoctorProfileSetupRequest,
    token?: string
  ): Promise<ApiResponse<DoctorProfile>> {
    await mockDelay(450);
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

    const updatedProfile: DoctorProfile = {
      ...accounts[index].profile,
      specialization: payload.specialization.trim(),
      qualifications: payload.qualifications.trim(),
      yearsOfExperience: payload.yearsOfExperience,
      consultationFee: payload.consultationFee,
      bio: payload.bio.trim(),
      licenseNumber: payload.licenseNumber.trim(),
      hospitalAffiliation: payload.hospitalAffiliation?.trim() || undefined,
      isAvailable: true,
      isProfileComplete: true,
    };

    accounts[index] = {
      ...accounts[index],
      profile: updatedProfile,
    };
    writeMockDoctorAccounts(accounts);

    return {
      success: true,
      message: "Clinical profile setup completed.",
      data: updatedProfile,
    };
  },

  async getCurrentDoctor(token?: string): Promise<ApiResponse<DoctorProfile>> {
    await mockDelay(200);
    const doctorId = extractDoctorIdFromMockToken(token);
    const accounts = readMockDoctorAccounts();
    const found = accounts.find((item) => item.profile.id === doctorId);

    if (!found) {
      throw new ApiClientError(
        {
          message: "Session not found.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    return {
      success: true,
      data: found.profile,
    };
  },

  async logout(): Promise<ApiResponse<null>> {
    await mockDelay(150);
    return {
      success: true,
      message: "Signed out successfully.",
      data: null,
    };
  },

  async resetPassword(): Promise<ApiResponse<null>> {
    await mockDelay(250);
    return {
      success: true,
      message: "Password reset completed in mock mode.",
      data: null,
    };
  },

  async changePassword(): Promise<ApiResponse<null>> {
    await mockDelay(250);
    return {
      success: true,
      message: "Password updated in mock mode.",
      data: null,
    };
  },
};
