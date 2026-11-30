import {
  canAmendPrescription,
  canCancelPrescription,
  canEditPrescription,
  canIssuePrescription,
  filterAndSortPrescriptions,
  isValidPrescriptionId,
  validateSavePrescriptionPayload,
} from "@/lib/doctor-prescriptions.validators";
import { ApiClientError } from "@/services/api/client";
import {
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import { mockDoctorPatientsAdapter } from "@/services/patients/doctor-patients.mock.adapter";
import type {
  ApiResponse,
  CancelPrescriptionPayload,
  DoctorPrescription,
  DoctorPrescriptionsAdapter,
  DoctorProfile,
  ListDoctorPrescriptionsParams,
  SavePrescriptionPayload,
} from "@/types";

const MOCK_PRESCRIPTIONS_STORAGE_KEY =
  "healbytes_mock_doctor_prescriptions_v1";

function daysOffsetIso(offsetDays: number, hour = 10): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  dt.setHours(hour, 0, 0, 0);
  return dt.toISOString();
}

function createSeededMockPrescriptions(): DoctorPrescription[] {
  const d14 = daysOffsetIso(-14, 10);
  const d21 = daysOffsetIso(-21, 14);
  const d3 = daysOffsetIso(-3, 11);
  const d10 = daysOffsetIso(-10, 15);
  const d120 = daysOffsetIso(-120, 9);

  return [
    {
      id: "rx_synth_101",
      prescriptionCode: "HB-RX-2026-101",
      doctorId: "doc_demo_verified",
      doctorName: "Dr. Elena Vance",
      doctorSpecialization: "Internal Medicine",
      doctorLicenseNumber: "HB-MD-48210",
      patientId: "pat_synth_101",
      patientCode: "HB-PT-1001",
      patientName: "Amina Tariq",
      patientAge: 42,
      patientGender: "Female",
      diagnosis: "Essential Hypertension",
      clinicalNotes:
        "Elevated morning home BP readings; renal function within normal range on CMP.",
      investigationRefs: ["Comprehensive Metabolic Panel (CMP)"],
      generalInstructions:
        "Maintain daily home blood pressure diary and follow low-sodium diet.",
      medicines: [
        {
          id: "med_101_1",
          medicineName: "Lisinopril",
          strength: "10 mg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Once daily (OD)",
          duration: "30 days",
          quantity: "30 tablets",
          foodTiming: "before_food",
          instructions: "Take at the same time each morning.",
        },
      ],
      status: "issued",
      prescribedAt: d14,
      issuedAt: d14,
      expiresAt: daysOffsetIso(76, 10),
      auditLog: [
        {
          id: "aud_101_1",
          action: "created_draft",
          timestamp: d14,
          actorName: "Dr. Elena Vance",
        },
        {
          id: "aud_101_2",
          action: "issued",
          timestamp: d14,
          actorName: "Dr. Elena Vance",
          note: "Prescription issued after CMP review.",
        },
      ],
      createdAt: d14,
      updatedAt: d14,
    },
    {
      id: "rx_synth_102",
      prescriptionCode: "HB-RX-2026-102",
      doctorId: "doc_demo_verified",
      doctorName: "Dr. Elena Vance",
      doctorSpecialization: "Internal Medicine",
      doctorLicenseNumber: "HB-MD-48210",
      patientId: "pat_synth_103",
      patientCode: "HB-PT-1003",
      patientName: "Omar Farooq",
      patientAge: 54,
      patientGender: "Male",
      diagnosis: "Post-Treatment Nausea Prophylaxis",
      clinicalNotes: "Quarterly supportive oncology follow-up.",
      investigationRefs: ["Surveillance Tumor Marker Follow-up Report"],
      generalInstructions: "Maintain adequate oral hydration.",
      medicines: [
        {
          id: "med_102_1",
          medicineName: "Ondansetron",
          strength: "4 mg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Every 8 hours as needed",
          duration: "14 days",
          quantity: "20 tablets",
          foodTiming: "anytime",
          instructions: "Do not exceed 3 tablets in 24 hours.",
        },
      ],
      status: "issued",
      prescribedAt: d21,
      issuedAt: d21,
      expiresAt: daysOffsetIso(69, 14),
      auditLog: [
        {
          id: "aud_102_1",
          action: "issued",
          timestamp: d21,
          actorName: "Dr. Elena Vance",
        },
      ],
      createdAt: d21,
      updatedAt: d21,
    },
    {
      id: "rx_synth_103",
      prescriptionCode: "HB-RX-2026-103",
      doctorId: "doc_demo_verified",
      doctorName: "Dr. Elena Vance",
      doctorSpecialization: "Internal Medicine",
      doctorLicenseNumber: "HB-MD-48210",
      patientId: "pat_synth_102",
      patientCode: "HB-PT-1002",
      patientName: "Nadia Chen",
      patientAge: 37,
      patientGender: "Female",
      diagnosis: "Subclinical Hypothyroidism Workup",
      clinicalNotes: "Pending final endocrine oncology multidisciplinary note.",
      investigationRefs: ["Endocrine Oncology Consultation Summary"],
      generalInstructions: "Review before issuing at next appointment.",
      medicines: [
        {
          id: "med_103_1",
          medicineName: "Levothyroxine",
          strength: "25 mcg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Once daily",
          duration: "30 days",
          quantity: "30 tablets",
          foodTiming: "empty_stomach",
          instructions: "Take 30–60 minutes before breakfast with water.",
        },
      ],
      status: "draft",
      prescribedAt: d3,
      auditLog: [
        {
          id: "aud_103_1",
          action: "created_draft",
          timestamp: d3,
          actorName: "Dr. Elena Vance",
        },
      ],
      createdAt: d3,
      updatedAt: d3,
    },
    {
      id: "rx_synth_104",
      prescriptionCode: "HB-RX-2026-104",
      doctorId: "doc_demo_verified",
      doctorName: "Dr. Elena Vance",
      doctorSpecialization: "Internal Medicine",
      doctorLicenseNumber: "HB-MD-48210",
      patientId: "pat_synth_104",
      patientCode: "HB-PT-1004",
      patientName: "Daniel Brooks",
      patientAge: 31,
      patientGender: "Male",
      diagnosis: "Seasonal Allergic Rhinitis",
      investigationRefs: [],
      medicines: [
        {
          id: "med_104_1",
          medicineName: "Cetirizine",
          strength: "10 mg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Once nightly",
          duration: "14 days",
          quantity: "14 tablets",
          foodTiming: "after_food",
        },
      ],
      status: "cancelled",
      prescribedAt: d10,
      issuedAt: d10,
      cancelledAt: daysOffsetIso(-9, 10),
      cancellationReason:
        "Switched to intranasal corticosteroid therapy per patient preference.",
      auditLog: [
        {
          id: "aud_104_1",
          action: "issued",
          timestamp: d10,
          actorName: "Dr. Elena Vance",
        },
        {
          id: "aud_104_2",
          action: "cancelled",
          timestamp: daysOffsetIso(-9, 10),
          actorName: "Dr. Elena Vance",
          note: "Switched to intranasal corticosteroid therapy per patient preference.",
        },
      ],
      createdAt: d10,
      updatedAt: daysOffsetIso(-9, 10),
    },
    {
      id: "rx_synth_105",
      prescriptionCode: "HB-RX-2025-088",
      doctorId: "doc_demo_verified",
      doctorName: "Dr. Elena Vance",
      doctorSpecialization: "Internal Medicine",
      doctorLicenseNumber: "HB-MD-48210",
      patientId: "pat_synth_101",
      patientCode: "HB-PT-1001",
      patientName: "Amina Tariq",
      patientAge: 42,
      patientGender: "Female",
      diagnosis: "Mild Peripheral Edema / Prior BP Regimen",
      investigationRefs: [],
      medicines: [
        {
          id: "med_105_1",
          medicineName: "Amlodipine",
          strength: "5 mg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Once daily",
          duration: "30 days",
          quantity: "30 tablets",
          foodTiming: "anytime",
        },
      ],
      status: "expired",
      prescribedAt: d120,
      issuedAt: d120,
      expiresAt: daysOffsetIso(-30, 9),
      auditLog: [
        {
          id: "aud_105_1",
          action: "issued",
          timestamp: d120,
          actorName: "Dr. Elena Vance",
        },
      ],
      createdAt: d120,
      updatedAt: d120,
    },
    {
      id: "rx_other_doc_999",
      prescriptionCode: "HB-RX-EXT-999",
      doctorId: "doc_other_practitioner",
      doctorName: "Dr. External Practitioner",
      patientId: "pat_restricted_999",
      patientCode: "HB-PT-9999",
      patientName: "Restricted External Patient",
      diagnosis: "Restricted External Case",
      investigationRefs: [],
      medicines: [
        {
          id: "med_ext_1",
          medicineName: "Confidential Medication",
          strength: "10 mg",
          dosage: "1 tablet",
          route: "oral",
          frequency: "Once daily",
          duration: "7 days",
          quantity: "7 tablets",
          foodTiming: "anytime",
        },
      ],
      status: "issued",
      prescribedAt: d10,
      issuedAt: d10,
      auditLog: [],
      createdAt: d10,
      updatedAt: d10,
    },
  ];
}

function readAllMockPrescriptions(): DoctorPrescription[] {
  if (typeof window === "undefined") {
    return createSeededMockPrescriptions();
  }

  try {
    const raw = window.localStorage.getItem(MOCK_PRESCRIPTIONS_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeededMockPrescriptions();
      window.localStorage.setItem(
        MOCK_PRESCRIPTIONS_STORAGE_KEY,
        JSON.stringify(seeded)
      );
      return seeded;
    }

    const parsed = JSON.parse(raw) as DoctorPrescription[];
    return Array.isArray(parsed) ? parsed : createSeededMockPrescriptions();
  } catch {
    return createSeededMockPrescriptions();
  }
}

function writeAllMockPrescriptions(list: DoctorPrescription[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOCK_PRESCRIPTIONS_STORAGE_KEY,
      JSON.stringify(list)
    );
  } catch {
    // Ignore storage quota errors.
  }
}

function resolveAuthenticatedDoctor(token?: string): DoctorProfile {
  const doctorId = extractDoctorIdFromMockToken(token);
  const accounts = readMockDoctorAccounts();
  const found = doctorId
    ? accounts.find((a) => a.profile.id === doctorId)?.profile
    : undefined;

  if (!found) {
    throw new ApiClientError(
      {
        message: "Your session has expired. Please sign in again.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  return found;
}

function assertValidAndOwnedPrescription(
  prescriptionId: string,
  doctorId: string,
  all: DoctorPrescription[]
): DoctorPrescription {
  if (!isValidPrescriptionId(prescriptionId)) {
    throw new ApiClientError(
      {
        message: "Invalid prescription identifier.",
        code: "INVALID_PRESCRIPTION_ID",
        statusCode: 400,
      },
      400
    );
  }

  const found = all.find((rx) => rx.id === prescriptionId);
  if (!found) {
    throw new ApiClientError(
      {
        message: "Prescription not found.",
        code: "NOT_FOUND",
        statusCode: 404,
      },
      404
    );
  }

  if (found.doctorId !== doctorId) {
    throw new ApiClientError(
      {
        message:
          "Unauthorized: you do not have access to another doctor's prescription.",
        code: "FORBIDDEN",
        statusCode: 403,
      },
      403
    );
  }

  return found;
}

function validateAndSanitizePayload(payload: SavePrescriptionPayload): void {
  const result = validateSavePrescriptionPayload(payload);
  if (!result.isValid) {
    const firstMsg =
      result.patientIdError ||
      result.diagnosisError ||
      result.medicinesListError ||
      result.clinicalNotesError ||
      result.generalInstructionsError ||
      "Prescription contains invalid or missing required fields.";
    throw new ApiClientError(
      {
        message: firstMsg,
        code: "VALIDATION_ERROR",
        statusCode: 422,
      },
      422
    );
  }
}

function generatePrescriptionCode(): string {
  const year = new Date().getFullYear();
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `HB-RX-${year}-${suffix}`;
}

/**
 * TEMPORARY MOCK ADAPTER:
 * Persists prescriptions per doctor in localStorage and verifies patient
 * ownership via `mockDoctorPatientsAdapter`.
 */
export const mockDoctorPrescriptionsAdapter: DoctorPrescriptionsAdapter = {
  async listPrescriptions(
    params?: ListDoctorPrescriptionsParams,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>> {
    await mockDelay(300);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions().filter(
      (rx) => rx.doctorId === doctor.id
    );

    const filtered = params
      ? filterAndSortPrescriptions(all, {
          search: params.search,
          status: params.status,
          date: params.date,
          sort: params.sort,
        })
      : filterAndSortPrescriptions(all, {});

    return {
      success: true,
      data: filtered,
    };
  },

  async getPrescriptionById(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(200);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions();
    const found = assertValidAndOwnedPrescription(
      prescriptionId,
      doctor.id,
      all
    );

    return {
      success: true,
      data: found,
    };
  },

  async listPatientPrescriptions(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription[]>> {
    await mockDelay(200);
    const doctor = resolveAuthenticatedDoctor(token);
    // Verify doctor is authorized for this patient (throws 403/404 if not).
    await mockDoctorPatientsAdapter.getPatientById(patientId, token);

    const scoped = readAllMockPrescriptions().filter(
      (rx) => rx.doctorId === doctor.id && rx.patientId === patientId
    );

    return {
      success: true,
      data: filterAndSortPrescriptions(scoped, { sort: "newest" }),
    };
  },

  async createDraft(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(350);
    const doctor = resolveAuthenticatedDoctor(token);
    validateAndSanitizePayload(payload);

    // Enforce patient ownership & authorization.
    const patientRes = await mockDoctorPatientsAdapter.getPatientById(
      payload.patientId,
      token
    );
    const patient = patientRes.data;
    const nowIso = new Date().toISOString();

    const created: DoctorPrescription = {
      id: `rx_${Date.now()}`,
      prescriptionCode: generatePrescriptionCode(),
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      doctorSpecialization: doctor.specialization,
      doctorLicenseNumber: doctor.licenseNumber,
      patientId: patient.id,
      patientCode: patient.patientCode,
      patientName: patient.fullName,
      patientAge: patient.age,
      patientGender: patient.gender,
      diagnosis: payload.diagnosis.trim(),
      clinicalNotes: payload.clinicalNotes?.trim() || undefined,
      investigationRefs: payload.investigationRefs.filter(Boolean),
      generalInstructions: payload.generalInstructions?.trim() || undefined,
      medicines: payload.medicines.map((m) => ({
        ...m,
        medicineName: m.medicineName.trim(),
        strength: m.strength.trim(),
        dosage: m.dosage.trim(),
        frequency: m.frequency.trim(),
        duration: m.duration.trim(),
        quantity: m.quantity.trim(),
        instructions: m.instructions?.trim() || undefined,
      })),
      status: "draft",
      prescribedAt: nowIso,
      auditLog: [
        {
          id: `aud_${Date.now()}`,
          action: "created_draft",
          timestamp: nowIso,
          actorName: doctor.fullName,
          note: "Saved as draft.",
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const all = readAllMockPrescriptions();
    writeAllMockPrescriptions([created, ...all]);

    return {
      success: true,
      message: "Prescription draft saved.",
      data: created,
    };
  },

  async updateDraft(
    prescriptionId: string,
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(350);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions();
    const current = assertValidAndOwnedPrescription(
      prescriptionId,
      doctor.id,
      all
    );

    if (!canEditPrescription(current.status)) {
      throw new ApiClientError(
        {
          message: `Cannot edit a prescription with status "${current.status}". Create a correction draft instead.`,
          code: "IMMUTABLE_PRESCRIPTION",
          statusCode: 409,
        },
        409
      );
    }

    validateAndSanitizePayload(payload);
    const patientRes = await mockDoctorPatientsAdapter.getPatientById(
      payload.patientId,
      token
    );
    const patient = patientRes.data;
    const nowIso = new Date().toISOString();

    const updated: DoctorPrescription = {
      ...current,
      patientId: patient.id,
      patientCode: patient.patientCode,
      patientName: patient.fullName,
      patientAge: patient.age,
      patientGender: patient.gender,
      diagnosis: payload.diagnosis.trim(),
      clinicalNotes: payload.clinicalNotes?.trim() || undefined,
      investigationRefs: payload.investigationRefs.filter(Boolean),
      generalInstructions: payload.generalInstructions?.trim() || undefined,
      medicines: payload.medicines.map((m) => ({
        ...m,
        medicineName: m.medicineName.trim(),
        strength: m.strength.trim(),
        dosage: m.dosage.trim(),
        frequency: m.frequency.trim(),
        duration: m.duration.trim(),
        quantity: m.quantity.trim(),
        instructions: m.instructions?.trim() || undefined,
      })),
      updatedAt: nowIso,
      auditLog: [
        ...current.auditLog,
        {
          id: `aud_${Date.now()}`,
          action: "updated_draft",
          timestamp: nowIso,
          actorName: doctor.fullName,
          note: "Draft updated.",
        },
      ],
    };

    writeAllMockPrescriptions(
      all.map((item) => (item.id === updated.id ? updated : item))
    );

    return {
      success: true,
      message: "Prescription draft updated.",
      data: updated,
    };
  },

  async issuePrescription(
    prescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(350);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions();
    const current = assertValidAndOwnedPrescription(
      prescriptionId,
      doctor.id,
      all
    );

    if (!canIssuePrescription(current.status)) {
      throw new ApiClientError(
        {
          message: `Only draft prescriptions can be issued (current status: "${current.status}").`,
          code: "INVALID_PRESCRIPTION_TRANSITION",
          statusCode: 409,
        },
        409
      );
    }

    validateAndSanitizePayload({
      patientId: current.patientId,
      diagnosis: current.diagnosis,
      clinicalNotes: current.clinicalNotes,
      investigationRefs: current.investigationRefs,
      generalInstructions: current.generalInstructions,
      medicines: current.medicines,
    });

    const nowIso = new Date().toISOString();
    const expiresAt = daysOffsetIso(90, 23);

    const issued: DoctorPrescription = {
      ...current,
      status: "issued",
      issuedAt: nowIso,
      expiresAt,
      updatedAt: nowIso,
      auditLog: [
        ...current.auditLog,
        {
          id: `aud_${Date.now()}`,
          action: "issued",
          timestamp: nowIso,
          actorName: doctor.fullName,
          note: "Prescription reviewed and issued.",
        },
      ],
    };

    writeAllMockPrescriptions(
      all.map((item) => (item.id === issued.id ? issued : item))
    );

    return {
      success: true,
      message: "Prescription issued successfully.",
      data: issued,
    };
  },

  async createAndIssuePrescription(
    payload: SavePrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    const draftRes = await this.createDraft(payload, token);
    return this.issuePrescription(draftRes.data.id, token);
  },

  async cancelPrescription(
    prescriptionId: string,
    payload: CancelPrescriptionPayload,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(300);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions();
    const current = assertValidAndOwnedPrescription(
      prescriptionId,
      doctor.id,
      all
    );

    if (!canCancelPrescription(current.status)) {
      throw new ApiClientError(
        {
          message: `Cannot cancel a prescription with status "${current.status}".`,
          code: "INVALID_PRESCRIPTION_TRANSITION",
          statusCode: 409,
        },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const trimmedReason = payload.reason?.trim() || undefined;
    const cancelled: DoctorPrescription = {
      ...current,
      status: "cancelled",
      cancelledAt: nowIso,
      cancellationReason: trimmedReason,
      updatedAt: nowIso,
      auditLog: [
        ...current.auditLog,
        {
          id: `aud_${Date.now()}`,
          action: "cancelled",
          timestamp: nowIso,
          actorName: doctor.fullName,
          note: trimmedReason || "Prescription cancelled by doctor.",
        },
      ],
    };

    writeAllMockPrescriptions(
      all.map((item) => (item.id === cancelled.id ? cancelled : item))
    );

    return {
      success: true,
      message: "Prescription cancelled.",
      data: cancelled,
    };
  },

  async createAmendmentDraft(
    sourcePrescriptionId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPrescription>> {
    await mockDelay(300);
    const doctor = resolveAuthenticatedDoctor(token);
    const all = readAllMockPrescriptions();
    const source = assertValidAndOwnedPrescription(
      sourcePrescriptionId,
      doctor.id,
      all
    );

    if (!canAmendPrescription(source.status)) {
      throw new ApiClientError(
        {
          message:
            "Only issued or expired prescriptions can generate a correction draft.",
          code: "INVALID_PRESCRIPTION_TRANSITION",
          statusCode: 409,
        },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const cloned: DoctorPrescription = {
      ...source,
      id: `rx_${Date.now()}`,
      prescriptionCode: generatePrescriptionCode(),
      status: "draft",
      prescribedAt: nowIso,
      issuedAt: undefined,
      expiresAt: undefined,
      cancelledAt: undefined,
      cancellationReason: undefined,
      supersedesPrescriptionId: source.prescriptionCode,
      medicines: source.medicines.map((m, idx) => ({
        ...m,
        id: `med_${Date.now()}_${idx}`,
      })),
      auditLog: [
        {
          id: `aud_${Date.now()}`,
          action: "amended_copy",
          timestamp: nowIso,
          actorName: doctor.fullName,
          note: `Created correction draft referencing ${source.prescriptionCode}.`,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    writeAllMockPrescriptions([cloned, ...all]);

    return {
      success: true,
      message: `Correction draft created from ${source.prescriptionCode}.`,
      data: cloned,
    };
  },
};
