import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { sanitizeDoctorDirectoryItems } from "@/components/patient/doctors/DoctorDiscoveryWorkspace";
import { PatientMedicalRecordsWorkspace } from "@/components/patient/PatientMedicalRecordsWorkspace";
import { PatientPrescriptionsWorkspace } from "@/components/patient/PatientPrescriptionsWorkspace";
import { PatientAuthContext } from "@/context";
import {
  isValidDocumentReference,
  isValidPatientId,
} from "@/lib/doctor-patients.validators";
import {
  isValidPrescriptionId,
  validateSavePrescriptionPayload,
} from "@/lib/doctor-prescriptions.validators";
import type { PatientProfile } from "@/types";

const SAMPLE_PATIENT_PROFILE: PatientProfile = {
  id: 4,
  userId: "4",
  fullName: "Ananya Patel",
  email: "ananya.patient@healbytes.demo",
  phoneNumber: "+919800000201",
  dateOfBirth: "1995-05-14",
  gender: "Female",
  bloodGroup: "O+",
  address: "12 Green Park, Bengaluru",
  emergencyContact: "+919800000901",
};

describe("Platform Bug Fixes — Validators, Directory Dedup & Document View", () => {
  it("accepts 1-digit and 2-digit database IDs for patients, prescriptions, and documents", () => {
    assert.equal(isValidPatientId("1"), true);
    assert.equal(isValidPatientId("4"), true);
    assert.equal(isValidPatientId("48"), true);
    assert.equal(isValidPatientId("pt_demo_1"), true);
    assert.equal(isValidPatientId(""), false);
    assert.equal(isValidPatientId("../etc"), false);

    assert.equal(isValidPrescriptionId("1"), true);
    assert.equal(isValidPrescriptionId("11"), true);
    assert.equal(isValidPrescriptionId(""), false);

    assert.equal(
      isValidDocumentReference({
        documentId: "8",
        fileName: "report.jpeg",
        mimeType: "image/jpeg",
        downloadEndpoint: "/api/v1/files/5",
      }),
      true
    );

    const rxCheck = validateSavePrescriptionPayload({
      patientId: "4",
      diagnosis: "Acute sinusitis",
      investigationRefs: [],
      medicines: [
        {
          id: "m1",
          medicineName: "Amoxicillin",
          strength: "500 mg",
          dosage: "1 capsule",
          route: "oral",
          frequency: "Twice daily",
          duration: "5 days",
          quantity: "10 capsules",
          foodTiming: "after_food",
        },
      ],
    });
    assert.equal(rxCheck.isValid, true);
    assert.equal(rxCheck.patientIdError, undefined);
  });

  it("deduplicates duplicate doctor directory entries by userId", () => {
    const items = sanitizeDoctorDirectoryItems([
      {
        id: 1,
        userId: 1,
        fullName: "Aarav Sharma",
        specialization: "Cardiology",
        qualification: "MD",
        experienceYears: 12,
        consultationFee: 800,
        consultationModes: ["VIRTUAL"],
        verificationStatus: "VERIFIED",
        availableSlots: [],
      },
      {
        id: 1,
        userId: 1,
        fullName: "Aarav Sharma",
        specialization: "Cardiology",
        qualification: "MD",
        experienceYears: 12,
        consultationFee: 800,
        consultationModes: ["VIRTUAL"],
        verificationStatus: "VERIFIED",
        availableSlots: [],
      },
      {
        id: 2,
        userId: 2,
        fullName: "Meera Nair",
        specialization: "Dermatology",
        qualification: "MD",
        experienceYears: 8,
        consultationFee: 600,
        consultationModes: ["IN_PERSON"],
        verificationStatus: "VERIFIED",
        availableSlots: [],
      },
    ]);

    assert.equal(items.length, 2);
    assert.deepEqual(
      items.map((d) => d.userId),
      [1, 2]
    );
  });

  it("renders patient prescriptions and medical records without primary Download buttons", () => {
    const providerValue = {
      patient: SAMPLE_PATIENT_PROFILE,
      user: {
        id: 4,
        fullName: "Ananya Patel",
        email: "ananya.patient@healbytes.demo",
        phoneNumber: "+919800000201",
        role: "PATIENT" as const,
        isActive: true,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      profile: SAMPLE_PATIENT_PROFILE,
      accessToken: "mock_token",
      isAuthenticated: true,
      isLoading: false,
      login: async () => {
        throw new Error("unused");
      },
      register: async () => {
        throw new Error("unused");
      },
      logout: async () => {},
      refreshProfile: async () => SAMPLE_PATIENT_PROFILE,
      syncPatientProfile: () => {},
    };

    const rxHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={providerValue}>
        <PatientPrescriptionsWorkspace />
      </PatientAuthContext.Provider>
    );
    assert.doesNotMatch(rxHtml, /Download PDF/);

    const recordsHtml = renderToStaticMarkup(
      <PatientAuthContext.Provider value={providerValue}>
        <PatientMedicalRecordsWorkspace />
      </PatientAuthContext.Provider>
    );
    assert.doesNotMatch(recordsHtml, />Download</);
  });
});
