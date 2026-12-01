import { ApiClientError } from "@/services/api/client";
import {
  extractPatientIdFromMockToken,
  mockPatientDelay,
  readMockPatientAccounts,
  writeMockPatientAccounts,
} from "@/services/mock/mockPatientStore";
import { assertPatientRequestAuth } from "@/services/patient-auth/patient-auth-retry";
import type {
  ApiResponse,
  PatientProfile,
  PatientProfileUpdateRequest,
  PatientUser,
} from "@/types";
import type {
  PatientProfileAdapter,
  PatientProfileRequestOptions,
  PatientProfileUpdateOptions,
} from "./patient-profile.adapter";
import {
  buildBackendPatientProfileUpdatePayload,
  normalizeOptionalProfileString,
} from "./patient-profile.mapper";

function resolveMockPatientRecordIndex(options?: PatientProfileRequestOptions): {
  patientId: string;
  index: number;
} {
  const token = assertPatientRequestAuth(options);

  if (token.startsWith("mock_hb_token_")) {
    throw new ApiClientError(
      {
        message: "Doctor credentials cannot access Patient Portal profiles.",
        code: "ROLE_MISMATCH",
        statusCode: 403,
      },
      403
    );
  }

  const patientId = extractPatientIdFromMockToken(token);
  if (!patientId) {
    throw new ApiClientError(
      {
        message: "Invalid or expired mock patient session.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  const accounts = readMockPatientAccounts();
  const index = accounts.findIndex(
    (record) => String(record.user.id) === String(patientId)
  );

  if (index === -1) {
    throw new ApiClientError(
      {
        message: "Patient profile not found.",
        code: "NOT_FOUND",
        statusCode: 404,
      },
      404
    );
  }

  const record = accounts[index];
  if (record.user.role !== "PATIENT" || !record.user.isActive) {
    throw new ApiClientError(
      {
        message: "Patient portal access is restricted to active patient accounts.",
        code: "FORBIDDEN",
        statusCode: 403,
      },
      403
    );
  }

  return { patientId, index };
}

/**
 * ISOLATED MOCK ADAPTER:
 * Used only when `env.useMockAuth` is enabled.
 * Persists updates in `mockPatientStore` so session reloads retain changes.
 */
export const mockPatientProfileAdapter: PatientProfileAdapter = {
  async getProfile(
    options?: PatientProfileRequestOptions
  ): Promise<ApiResponse<PatientProfile>> {
    await mockPatientDelay(180);
    const { index } = resolveMockPatientRecordIndex(options);
    const accounts = readMockPatientAccounts();

    return {
      success: true,
      data: structuredClone(accounts[index].profile),
    };
  },

  async updateProfile(
    payload: PatientProfileUpdateRequest,
    options?: PatientProfileUpdateOptions
  ): Promise<ApiResponse<PatientProfile>> {
    await mockPatientDelay(240);
    const { index } = resolveMockPatientRecordIndex(options);
    const accounts = readMockPatientAccounts();
    const existing = accounts[index];

    const wirePayload = buildBackendPatientProfileUpdatePayload(
      payload,
      options?.baselineProfile ?? existing.profile
    );

    const now = new Date().toISOString();

    const updatedUser: PatientUser = {
      ...existing.user,
      fullName: wirePayload.full_name ?? existing.user.fullName,
      phoneNumber: wirePayload.phone ?? existing.user.phoneNumber,
      updatedAt: now,
    };

    const updatedProfile: PatientProfile = {
      ...existing.profile,
      fullName: wirePayload.full_name ?? existing.profile.fullName,
      phoneNumber: wirePayload.phone ?? existing.profile.phoneNumber,
      dateOfBirth:
        wirePayload.date_of_birth !== undefined
          ? wirePayload.date_of_birth
          : existing.profile.dateOfBirth,
      gender:
        wirePayload.gender !== undefined
          ? normalizeOptionalProfileString(wirePayload.gender)
          : existing.profile.gender,
      bloodGroup:
        wirePayload.blood_group !== undefined
          ? normalizeOptionalProfileString(wirePayload.blood_group)
          : existing.profile.bloodGroup,
      address:
        wirePayload.address !== undefined
          ? normalizeOptionalProfileString(wirePayload.address)
          : existing.profile.address,
      emergencyContact:
        wirePayload.emergency_contact !== undefined
          ? normalizeOptionalProfileString(wirePayload.emergency_contact)
          : existing.profile.emergencyContact,
      medicalNotes:
        wirePayload.medical_notes !== undefined
          ? normalizeOptionalProfileString(wirePayload.medical_notes)
          : existing.profile.medicalNotes,
      updatedAt: now,
    };

    const nextAccounts = [...accounts];
    nextAccounts[index] = {
      ...existing,
      user: updatedUser,
      profile: updatedProfile,
    };
    writeMockPatientAccounts(nextAccounts);

    return {
      success: true,
      message: "Patient profile updated successfully.",
      data: structuredClone(updatedProfile),
    };
  },
};
