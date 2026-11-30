import {
  filterAndSortDoctorPatients,
  filterAuthorizedRecordsForDoctor,
  filterPatientMedicalRecords,
  isDoctorAuthorizedForPatient,
  isValidPatientId,
} from "@/lib/doctor-patients.validators";
import { ApiClientError } from "@/services/api/client";
import {
  extractDoctorIdFromMockToken,
  mockDelay,
  readMockDoctorAccounts,
} from "@/services/mock/mockDoctorStore";
import type {
  ApiResponse,
  DoctorPatientRecord,
  DoctorPatientsAdapter,
  ListDoctorPatientsParams,
  MedicalRecordCategory,
  PaginatedResponse,
  PatientMedicalRecord,
} from "@/types";

function daysOffsetIso(offsetDays: number, hour = 10): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

/**
 * Isolated synthetic patient dataset for frontend testing while Member 3's
 * Patient & Document Storage APIs are under development.
 */
function buildSyntheticMockPatients(): DoctorPatientRecord[] {
  return [
    {
      id: "pat_synth_101",
      patientCode: "HB-PT-1001",
      authorizedDoctorIds: ["doc_demo_verified"],
      fullName: "Amina Tariq",
      age: 42,
      dateOfBirth: "1984-04-18",
      gender: "Female",
      primaryCondition: "Essential Hypertension",
      status: "active",
      lastVisitAt: daysOffsetIso(-14, 10),
      nextAppointmentAt: daysOffsetIso(2, 10),
      contact: {
        phoneNumber: "+1 (555) 301-4410",
        email: "amina.tariq@example.test",
        isContactAuthorized: true,
      },
      appointmentHistory: [
        {
          id: "apt_hist_101_a",
          patientId: "pat_synth_101",
          patientName: "Amina Tariq",
          scheduledAt: daysOffsetIso(-14, 10),
          durationMinutes: 30,
          mode: "video",
          status: "completed",
          reason: "Initial blood pressure therapy follow-up",
        },
        {
          id: "apt_hist_101_b",
          patientId: "pat_synth_101",
          patientName: "Amina Tariq",
          scheduledAt: daysOffsetIso(2, 10),
          durationMinutes: 30,
          mode: "video",
          status: "confirmed",
          reason: "Hypertension medication review & blood pressure log",
        },
      ],
      consultations: [
        {
          id: "con_101_a",
          date: daysOffsetIso(-14, 10),
          mode: "video",
          chiefComplaint: "Elevated morning BP readings",
          assessment: "Mildly elevated systolic pressure; continue current regimen.",
        },
      ],
      prescriptions: [],
      clinicalNotes: [
        {
          id: "note_101_a",
          recordedAt: daysOffsetIso(-14, 11),
          authorName: "Dr. Elena Vance",
          summary: "Advised home BP diary for 14 days and repeat renal panel.",
        },
      ],
      medicalRecords: [
        {
          id: "rec_101_lab",
          patientId: "pat_synth_101",
          doctorId: "doc_demo_verified",
          title: "Comprehensive Metabolic Panel (CMP)",
          category: "laboratory_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-18, 9),
          uploadedBy: "Patient Portal Upload",
          sourceFacility: "Metro Clinical Diagnostics",
          summary: "Electrolytes and renal function within normal reference range.",
          fileReference: {
            documentId: "doc_ref_101_cmp",
            fileName: "amina-cmp-panel.pdf",
            mimeType: "application/pdf",
            sizeLabel: "420 KB",
          },
        },
        {
          id: "rec_101_diag",
          patientId: "pat_synth_101",
          doctorId: "doc_demo_verified",
          title: "12-Lead Resting ECG Report",
          category: "diagnostic_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-20, 14),
          uploadedBy: "Metro Cardiology Lab",
          sourceFacility: "Metro Cardiology Lab",
          summary: "Normal sinus rhythm; no acute ischemic changes.",
          fileReference: {
            documentId: "doc_ref_101_ecg",
            fileName: "resting-ecg-2026.pdf",
            mimeType: "application/pdf",
            sizeLabel: "1.1 MB",
          },
        },
      ],
    },
    {
      id: "pat_synth_102",
      patientCode: "HB-PT-1002",
      authorizedDoctorIds: ["doc_demo_verified"],
      fullName: "Nadia Chen",
      age: 37,
      dateOfBirth: "1989-09-03",
      gender: "Female",
      primaryCondition: "Thyroid Nodule Surveillance",
      status: "follow_up",
      lastVisitAt: daysOffsetIso(-7, 11),
      nextAppointmentAt: daysOffsetIso(4, 14),
      contact: {
        phoneNumber: "+1 (555) 303-1944",
        isContactAuthorized: true,
      },
      appointmentHistory: [
        {
          id: "apt_hist_102_a",
          patientId: "pat_synth_102",
          patientName: "Nadia Chen",
          scheduledAt: daysOffsetIso(-7, 11),
          durationMinutes: 30,
          mode: "in_person",
          status: "completed",
          reason: "Fine-needle biopsy result review",
        },
      ],
      consultations: [
        {
          id: "con_102_a",
          date: daysOffsetIso(-7, 11),
          mode: "in_person",
          chiefComplaint: "Follow-up on thyroid ultrasound and biopsy",
          assessment: "Reviewed pathology; schedule oncology multidisciplinary consult.",
        },
      ],
      prescriptions: [],
      clinicalNotes: [
        {
          id: "note_102_a",
          recordedAt: daysOffsetIso(-7, 12),
          authorName: "Dr. Elena Vance",
          summary: "Patient provided outside histopathology slides for review.",
        },
      ],
      medicalRecords: [
        {
          id: "rec_102_onco",
          patientId: "pat_synth_102",
          doctorId: "doc_demo_verified",
          title: "Endocrine Oncology Consultation Summary",
          category: "oncology_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-5, 15),
          sourceFacility: "City Oncology Institute",
          summary: "Multidisciplinary staging & surveillance recommendations.",
          fileReference: {
            documentId: "doc_ref_102_onco",
            fileName: "endocrine-oncology-summary.pdf",
            mimeType: "application/pdf",
            sizeLabel: "890 KB",
          },
        },
        {
          id: "rec_102_biopsy",
          patientId: "pat_synth_102",
          doctorId: "doc_demo_verified",
          title: "Thyroid FNA Biopsy Procedure Report",
          category: "biopsy_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-12, 10),
          sourceFacility: "Central Diagnostic Imaging",
          summary: "Ultrasound-guided fine-needle aspiration of right lobe nodule.",
          fileReference: {
            documentId: "doc_ref_102_biopsy",
            fileName: "thyroid-fna-biopsy.pdf",
            mimeType: "application/pdf",
            sizeLabel: "640 KB",
          },
        },
        {
          id: "rec_102_histo",
          patientId: "pat_synth_102",
          doctorId: "doc_demo_verified",
          title: "Histopathology Tissue Evaluation",
          category: "histopathology_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-10, 16),
          sourceFacility: "National Pathology Reference Lab",
          summary: "Microscopic cellular morphology and follicular evaluation.",
          fileReference: {
            documentId: "doc_ref_102_histo",
            fileName: "histopathology-eval-102.pdf",
            mimeType: "application/pdf",
            sizeLabel: "1.4 MB",
          },
        },
        {
          id: "rec_102_unclassified",
          patientId: "pat_synth_102",
          doctorId: "doc_demo_verified",
          title: "Scanned External Hospital Packet",
          category: "unclassified",
          classificationStatus: "unclassified",
          recordedAt: daysOffsetIso(-2, 9),
          uploadedBy: "Patient Portal Upload",
          summary:
            "Uploaded document awaiting classification by backend document pipeline.",
          fileReference: {
            documentId: "doc_ref_102_scan",
            fileName: "external-hospital-scan.pdf",
            mimeType: "application/pdf",
            sizeLabel: "2.3 MB",
          },
        },
      ],
    },
    {
      id: "pat_synth_103",
      patientCode: "HB-PT-1003",
      authorizedDoctorIds: ["doc_demo_verified"],
      fullName: "Omar Farooq",
      age: 54,
      dateOfBirth: "1972-11-12",
      gender: "Male",
      primaryCondition: "Post-Treatment Oncology Follow-Up",
      status: "follow_up",
      lastVisitAt: daysOffsetIso(-21, 14),
      contact: {
        phoneNumber: "+1 (555) 304-7752",
        email: "omar.farooq@example.test",
        isContactAuthorized: true,
      },
      appointmentHistory: [
        {
          id: "apt_hist_103_a",
          patientId: "pat_synth_103",
          patientName: "Omar Farooq",
          scheduledAt: daysOffsetIso(-21, 14),
          durationMinutes: 30,
          mode: "in_person",
          status: "completed",
          reason: "Quarterly post-remission follow-up",
        },
      ],
      consultations: [],
      prescriptions: [],
      clinicalNotes: [],
      medicalRecords: [
        {
          id: "rec_103_cancer",
          patientId: "pat_synth_103",
          doctorId: "doc_demo_verified",
          title: "Surveillance Tumor Marker Follow-up Report",
          category: "cancer_related_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-22, 11),
          sourceFacility: "Regional Cancer Center",
          summary: "Quarterly surveillance marker assessment stable.",
          fileReference: {
            documentId: "doc_ref_103_cancer",
            fileName: "surveillance-markers-q4.pdf",
            mimeType: "application/pdf",
            sizeLabel: "510 KB",
          },
        },
        {
          id: "rec_103_rx",
          patientId: "pat_synth_103",
          doctorId: "doc_demo_verified",
          title: "Outpatient Supportive Care Prescription",
          category: "prescription",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-21, 14),
          uploadedBy: "Dr. Elena Vance",
          fileReference: {
            documentId: "doc_ref_103_rx",
            fileName: "supportive-care-rx.pdf",
            mimeType: "application/pdf",
            sizeLabel: "190 KB",
          },
        },
        {
          id: "rec_103_medorder",
          patientId: "pat_synth_103",
          doctorId: "doc_demo_verified",
          title: "Infusion Clinic Antiemetic Medication Order",
          category: "medication_order",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-25, 13),
          sourceFacility: "Regional Cancer Center",
          fileReference: {
            documentId: "doc_ref_103_order",
            fileName: "medication-order-infusion.pdf",
            mimeType: "application/pdf",
            sizeLabel: "240 KB",
          },
        },
      ],
    },
    {
      id: "pat_synth_104",
      patientCode: "HB-PT-1004",
      authorizedDoctorIds: ["doc_demo_verified"],
      fullName: "Daniel Brooks",
      age: 31,
      gender: "Male",
      primaryCondition: "Seasonal Allergic Rhinitis",
      status: "active",
      lastVisitAt: daysOffsetIso(-30, 15),
      nextAppointmentAt: daysOffsetIso(1, 11),
      contact: {
        isContactAuthorized: false,
      },
      appointmentHistory: [
        {
          id: "apt_hist_104_a",
          patientId: "pat_synth_104",
          patientName: "Daniel Brooks",
          scheduledAt: daysOffsetIso(-30, 15),
          durationMinutes: 30,
          mode: "video",
          status: "completed",
          reason: "Allergy baseline evaluation",
        },
      ],
      consultations: [],
      prescriptions: [],
      clinicalNotes: [],
      medicalRecords: [
        {
          id: "rec_104_other",
          patientId: "pat_synth_104",
          doctorId: "doc_demo_verified",
          title: "Immunization & Travel Clearance Certificate",
          category: "other",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-32, 10),
          uploadedBy: "Patient Portal Upload",
          summary: "Standard adult vaccination record.",
          fileReference: {
            documentId: "doc_ref_104_imm",
            fileName: "immunization-certificate.pdf",
            mimeType: "application/pdf",
            sizeLabel: "310 KB",
          },
        },
      ],
    },
    {
      id: "pat_synth_105",
      patientCode: "HB-PT-1005",
      authorizedDoctorIds: ["doc_demo_verified"],
      fullName: "Hannah Kim",
      status: "inactive",
      lastVisitAt: daysOffsetIso(-90, 16),
      appointmentHistory: [
        {
          id: "apt_hist_105_a",
          patientId: "pat_synth_105",
          patientName: "Hannah Kim",
          scheduledAt: daysOffsetIso(-90, 16),
          durationMinutes: 30,
          mode: "in_person",
          status: "cancelled",
          reason: "Travel immunization consultation",
        },
      ],
      consultations: [],
      prescriptions: [],
      clinicalNotes: [],
      medicalRecords: [],
    },
    {
      id: "pat_restricted_999",
      patientCode: "HB-PT-9999",
      authorizedDoctorIds: ["doc_other_practitioner"],
      fullName: "Restricted External Patient",
      status: "active",
      appointmentHistory: [],
      consultations: [],
      prescriptions: [],
      clinicalNotes: [],
      medicalRecords: [
        {
          id: "rec_999_private",
          patientId: "pat_restricted_999",
          doctorId: "doc_other_practitioner",
          title: "Unauthorized External Record",
          category: "laboratory_report",
          classificationStatus: "classified",
          recordedAt: daysOffsetIso(-3, 9),
        },
      ],
    },
  ];
}

function resolveAuthenticatedDoctorId(token?: string): string {
  const doctorId = extractDoctorIdFromMockToken(token);
  const accounts = readMockDoctorAccounts();
  const exists = doctorId && accounts.some((a) => a.profile.id === doctorId);

  if (!doctorId || !exists) {
    throw new ApiClientError(
      {
        message: "Your session has expired. Please sign in again.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }

  return doctorId;
}

function sanitizePatientForDoctor(
  patient: DoctorPatientRecord,
  doctorId: string
): DoctorPatientRecord {
  const authorizedRecords = filterAuthorizedRecordsForDoctor(
    patient.medicalRecords,
    doctorId,
    patient.id
  );

  const sanitizedContact =
    patient.contact && patient.contact.isContactAuthorized
      ? patient.contact
      : { isContactAuthorized: false };

  return {
    ...patient,
    contact: sanitizedContact,
    medicalRecords: authorizedRecords,
  };
}

/**
 * TEMPORARY MOCK ADAPTER:
 * Provides doctor-scoped synthetic patient records until Member 3's backend
 * Patient & Document Storage APIs are ready.
 */
export const mockDoctorPatientsAdapter: DoctorPatientsAdapter = {
  async listPatients(
    params?: ListDoctorPatientsParams,
    token?: string
  ): Promise<ApiResponse<PaginatedResponse<DoctorPatientRecord>>> {
    await mockDelay(300);
    const doctorId = resolveAuthenticatedDoctorId(token);

    const scopedPatients = buildSyntheticMockPatients()
      .filter((patient) => isDoctorAuthorizedForPatient(patient, doctorId))
      .map((patient) => sanitizePatientForDoctor(patient, doctorId));

    const filtered = filterAndSortDoctorPatients(scopedPatients, {
      search: params?.search,
      filter: params?.filter,
      sort: params?.sort,
    });

    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 50;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return {
      success: true,
      data: {
        items: filtered.slice(start, start + pageSize),
        total,
        page,
        pageSize,
        totalPages,
      },
    };
  },

  async getPatientById(
    patientId: string,
    token?: string
  ): Promise<ApiResponse<DoctorPatientRecord>> {
    await mockDelay(250);
    const doctorId = resolveAuthenticatedDoctorId(token);

    if (!isValidPatientId(patientId)) {
      throw new ApiClientError(
        {
          message: "Invalid patient identifier.",
          code: "INVALID_PATIENT_ID",
          statusCode: 400,
        },
        400
      );
    }

    const found = buildSyntheticMockPatients().find(
      (patient) => patient.id === patientId
    );

    if (!found) {
      throw new ApiClientError(
        {
          message: "Patient record not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    if (!isDoctorAuthorizedForPatient(found, doctorId)) {
      throw new ApiClientError(
        {
          message:
            "Unauthorized: you do not have access to this patient's records.",
          code: "FORBIDDEN",
          statusCode: 403,
        },
        403
      );
    }

    return {
      success: true,
      data: sanitizePatientForDoctor(found, doctorId),
    };
  },

  async getPatientMedicalRecords(
    patientId: string,
    category: MedicalRecordCategory | "all" = "all",
    token?: string
  ): Promise<ApiResponse<PatientMedicalRecord[]>> {
    await mockDelay(200);
    const doctorId = resolveAuthenticatedDoctorId(token);

    if (!isValidPatientId(patientId)) {
      throw new ApiClientError(
        {
          message: "Invalid patient identifier.",
          code: "INVALID_PATIENT_ID",
          statusCode: 400,
        },
        400
      );
    }

    const found = buildSyntheticMockPatients().find(
      (patient) => patient.id === patientId
    );

    if (!found) {
      throw new ApiClientError(
        {
          message: "Patient record not found.",
          code: "NOT_FOUND",
          statusCode: 404,
        },
        404
      );
    }

    if (!isDoctorAuthorizedForPatient(found, doctorId)) {
      throw new ApiClientError(
        {
          message:
            "Unauthorized: you do not have access to this patient's medical records.",
          code: "FORBIDDEN",
          statusCode: 403,
        },
        403
      );
    }

    const authorized = filterAuthorizedRecordsForDoctor(
      found.medicalRecords,
      doctorId,
      found.id
    );

    return {
      success: true,
      data: filterPatientMedicalRecords(authorized, category),
    };
  },
};
