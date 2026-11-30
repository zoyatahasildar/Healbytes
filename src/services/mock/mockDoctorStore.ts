import type { DoctorProfile } from "@/types";

export interface MockDoctorRecord {
  password: string;
  profile: DoctorProfile;
}

const MOCK_USERS_STORAGE_KEY = "healbytes_mock_doctor_accounts_v1";

const SEEDED_DOCTORS: MockDoctorRecord[] = [
  {
    password: "HealBytes@2026",
    profile: {
      id: "doc_demo_verified",
      fullName: "Dr. Elena Vance",
      email: "doctor@healbytes.com",
      phoneNumber: "+1 (555) 234-8910",
      specialization: "Internal Medicine",
      qualifications: "MBBS, MD (Internal Medicine)",
      licenseNumber: "HB-MD-48210",
      hospitalAffiliation: "HealBytes Telehealth Medical Center",
      yearsOfExperience: 9,
      consultationFee: 85,
      bio: "Board-certified internist focusing on preventive adult medicine, chronic disease management, and evidence-based virtual consultations.",
      isAvailable: true,
      isVerified: true,
      isProfileComplete: true,
    },
  },
  {
    password: "HealBytes@2026",
    profile: {
      id: "doc_demo_onboarding",
      fullName: "Dr. Marcus Patel",
      email: "onboarding@healbytes.com",
      phoneNumber: "+1 (555) 765-4321",
      specialization: "Cardiology",
      qualifications: "MBBS, DM (Cardiology)",
      yearsOfExperience: 6,
      consultationFee: 110,
      bio: "Clinical cardiologist specializing in preventive cardiology, hypertension care, and remote cardiac follow-ups.",
      isAvailable: false,
      isVerified: false,
      isProfileComplete: false,
    },
  },
];

export function mockDelay(ms = 400): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function readMockDoctorAccounts(): MockDoctorRecord[] {
  if (typeof window === "undefined") {
    return [...SEEDED_DOCTORS];
  }

  try {
    const raw = window.localStorage.getItem(MOCK_USERS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        MOCK_USERS_STORAGE_KEY,
        JSON.stringify(SEEDED_DOCTORS)
      );
      return [...SEEDED_DOCTORS];
    }

    const parsed = JSON.parse(raw) as MockDoctorRecord[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : [...SEEDED_DOCTORS];
  } catch {
    return [...SEEDED_DOCTORS];
  }
}

export function writeMockDoctorAccounts(records: MockDoctorRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOCK_USERS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export function createMockDoctorToken(doctorId: string): string {
  return `mock_hb_token_${doctorId}`;
}

export function extractDoctorIdFromMockToken(token?: string): string | null {
  if (!token || !token.startsWith("mock_hb_token_")) return null;
  return token.replace("mock_hb_token_", "");
}
