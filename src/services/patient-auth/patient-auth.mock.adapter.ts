import { ApiClientError } from "@/services/api/client";
import {
  createMockPatientRefreshToken,
  createMockPatientToken,
  extractPatientIdFromMockRefreshToken,
  extractPatientIdFromMockToken,
  hashMockPatientPassword,
  mockPatientDelay,
  readMockPatientAccounts,
  writeMockPatientAccounts,
} from "@/services/mock/mockPatientStore";
import type {
  ApiResponse,
  HydratedPatientPayload,
  PatientAuthSession,
  PatientLoginRequest,
  PatientProfile,
  PatientRegisterRequest,
  PatientUser,
} from "@/types";
import type { PatientAuthAdapter } from "./patient-auth.adapter";

/**
 * TEMPORARY MOCK ADAPTER:
 * Used only when NEXT_PUBLIC_USE_MOCK_AUTH is enabled.
 * Uses isolated patient storage and enforces PATIENT role checks.
 */
export const mockPatientAuthAdapter: PatientAuthAdapter = {
  async login(
    payload: PatientLoginRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    await mockPatientDelay(400);
    const accounts = readMockPatientAccounts();
    const normalizedEmail = payload.email.trim().toLowerCase();

    const matched = accounts.find(
      (record) => record.user.email.toLowerCase() === normalizedEmail
    );

    if (!matched || !matched.passwordHash) {
      throw new ApiClientError(
        {
          message:
            "Invalid email or password. Register a patient account to sign in during mock mode.",
          code: "INVALID_CREDENTIALS",
          statusCode: 401,
        },
        401
      );
    }

    const candidateHash = await hashMockPatientPassword(payload.password);
    if (matched.passwordHash !== candidateHash) {
      throw new ApiClientError(
        {
          message: "Invalid email or password.",
          code: "INVALID_CREDENTIALS",
          statusCode: 401,
        },
        401
      );
    }

    if (matched.user.role !== "PATIENT") {
      throw new ApiClientError(
        {
          message:
            "This account is not a patient account. Please sign in through the Doctor Portal.",
          code: "ROLE_MISMATCH",
          statusCode: 403,
        },
        403
      );
    }

    if (!matched.user.isActive) {
      throw new ApiClientError(
        {
          message: "This patient account is inactive.",
          code: "ACCOUNT_INACTIVE",
          statusCode: 403,
        },
        403
      );
    }

    return {
      success: true,
      message: "Signed in successfully.",
      data: {
        accessToken: createMockPatientToken(matched.user.id),
        refreshToken: createMockPatientRefreshToken(matched.user.id),
        tokenType: "bearer",
        expiresIn: 3600,
        user: matched.user,
        profile: matched.profile,
      },
    };
  },

  async register(
    payload: PatientRegisterRequest
  ): Promise<ApiResponse<PatientAuthSession>> {
    await mockPatientDelay(450);
    const accounts = readMockPatientAccounts();
    const normalizedEmail = payload.email.trim().toLowerCase();

    const existing = accounts.find(
      (record) => record.user.email.toLowerCase() === normalizedEmail
    );
    if (existing) {
      throw new ApiClientError(
        {
          message: "An account with this email already exists.",
          code: "CONFLICT",
          statusCode: 409,
        },
        409
      );
    }

    const now = new Date().toISOString();
    const userId = `pat_${Date.now()}`;
    const fullName = payload.fullName.trim();
    const phoneNumber = payload.phoneNumber.trim();
    const passwordHash = await hashMockPatientPassword(payload.password);

    const newUser: PatientUser = {
      id: userId,
      fullName,
      email: normalizedEmail,
      phoneNumber,
      role: "PATIENT",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const newProfile: PatientProfile = {
      id: accounts.length + 1,
      userId,
      fullName,
      email: normalizedEmail,
      phoneNumber,
      dateOfBirth: payload.dateOfBirth?.trim() || undefined,
      gender: payload.gender?.trim() || undefined,
      bloodGroup: payload.bloodGroup?.trim() || undefined,
      address: payload.address?.trim() || undefined,
      emergencyContact: payload.emergencyContact?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    writeMockPatientAccounts([
      ...accounts,
      { passwordHash, user: newUser, profile: newProfile },
    ]);

    return {
      success: true,
      message: "Patient account created successfully.",
      data: {
        accessToken: createMockPatientToken(userId),
        refreshToken: createMockPatientRefreshToken(userId),
        tokenType: "bearer",
        expiresIn: 3600,
        user: newUser,
        profile: newProfile,
      },
    };
  },

  async getCurrentPatient(
    token?: string
  ): Promise<ApiResponse<HydratedPatientPayload>> {
    await mockPatientDelay(180);
    const patientId = extractPatientIdFromMockToken(token);
    if (!patientId) {
      throw new ApiClientError(
        {
          message: "Invalid or expired patient session.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    const accounts = readMockPatientAccounts();
    const found = accounts.find(
      (record) => String(record.user.id) === String(patientId)
    );

    if (!found || found.user.role !== "PATIENT" || !found.user.isActive) {
      throw new ApiClientError(
        {
          message: "Patient session not found.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    return {
      success: true,
      data: {
        user: found.user,
        profile: found.profile,
      },
    };
  },

  async refreshSession(
    refreshToken: string
  ): Promise<ApiResponse<PatientAuthSession>> {
    await mockPatientDelay(200);
    const patientId = extractPatientIdFromMockRefreshToken(refreshToken);
    if (!patientId) {
      throw new ApiClientError(
        {
          message: "Invalid or expired refresh token.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    const accounts = readMockPatientAccounts();
    const found = accounts.find(
      (record) => String(record.user.id) === String(patientId)
    );

    if (!found || found.user.role !== "PATIENT" || !found.user.isActive) {
      throw new ApiClientError(
        {
          message: "Patient session not found.",
          code: "UNAUTHORIZED",
          statusCode: 401,
        },
        401
      );
    }

    return {
      success: true,
      message: "Session refreshed successfully.",
      data: {
        accessToken: createMockPatientToken(found.user.id),
        refreshToken: createMockPatientRefreshToken(found.user.id),
        tokenType: "bearer",
        expiresIn: 3600,
        user: found.user,
        profile: found.profile,
      },
    };
  },

  async logout(): Promise<ApiResponse<null>> {
    await mockPatientDelay(120);
    return {
      success: true,
      message: "Logged out successfully.",
      data: null,
    };
  },
};
