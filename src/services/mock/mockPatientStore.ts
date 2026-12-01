import type {
  PatientAppointment,
  PatientDoctorAvailableSlot,
  PatientDoctorSummary,
  PatientProfile,
  PatientUser,
} from "@/types";

export interface MockPatientRecord {
  /**
   * Hex-encoded SHA-256 digest of the account password created at runtime.
   * Null for profile-only seeded entries so no credentials are hardcoded.
   */
  passwordHash: string | null;
  user: PatientUser;
  profile: PatientProfile;
}

const MOCK_PATIENT_ACCOUNTS_STORAGE_KEY =
  "healbytes_mock_patient_accounts_v1";
const MOCK_PATIENT_TOKEN_PREFIX = "mock_hb_patient_token_";
const MOCK_PATIENT_REFRESH_PREFIX = "mock_hb_patient_refresh_";

const SEEDED_PATIENTS: MockPatientRecord[] = [
  {
    passwordHash: null,
    user: {
      id: "pat_demo_ananya",
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phoneNumber: "+919800000201",
      role: "PATIENT",
      isActive: true,
      createdAt: "2026-11-30T00:00:00.000Z",
      updatedAt: "2026-11-30T00:00:00.000Z",
    },
    profile: {
      id: 1,
      userId: "pat_demo_ananya",
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phoneNumber: "+919800000201",
      dateOfBirth: "1995-05-14",
      gender: "Female",
      bloodGroup: "O+",
      address: "12 Green Park, Bengaluru",
      emergencyContact: "+919800000901",
      createdAt: "2026-11-30T00:00:00.000Z",
      updatedAt: "2026-11-30T00:00:00.000Z",
    },
  },
];

export function mockPatientDelay(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function hashMockPatientPassword(
  password: string
): Promise<string> {
  if (typeof globalThis.crypto?.subtle !== "undefined") {
    const encoded = new TextEncoder().encode(password);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  // Deterministic fallback only when Web Crypto SubtleCrypto is unavailable.
  let hash = 2166136261;
  for (let i = 0; i < password.length; i += 1) {
    hash ^= password.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}

export function readMockPatientAccounts(): MockPatientRecord[] {
  if (typeof window === "undefined") {
    return [...SEEDED_PATIENTS];
  }

  try {
    const raw = window.localStorage.getItem(MOCK_PATIENT_ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        MOCK_PATIENT_ACCOUNTS_STORAGE_KEY,
        JSON.stringify(SEEDED_PATIENTS)
      );
      return [...SEEDED_PATIENTS];
    }

    const parsed = JSON.parse(raw) as MockPatientRecord[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : [...SEEDED_PATIENTS];
  } catch {
    return [...SEEDED_PATIENTS];
  }
}

export function writeMockPatientAccounts(records: MockPatientRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOCK_PATIENT_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export function createMockPatientToken(patientUserId: string | number): string {
  return `${MOCK_PATIENT_TOKEN_PREFIX}${String(patientUserId)}`;
}

export function createMockPatientRefreshToken(
  patientUserId: string | number
): string {
  return `${MOCK_PATIENT_REFRESH_PREFIX}${String(patientUserId)}`;
}

export function extractPatientIdFromMockToken(token?: string): string | null {
  if (!token || !token.startsWith(MOCK_PATIENT_TOKEN_PREFIX)) {
    return null;
  }
  const id = token.slice(MOCK_PATIENT_TOKEN_PREFIX.length).trim();
  return id || null;
}

export function extractPatientIdFromMockRefreshToken(
  refreshToken?: string
): string | null {
  if (
    !refreshToken ||
    !refreshToken.startsWith(MOCK_PATIENT_REFRESH_PREFIX)
  ) {
    return null;
  }
  const id = refreshToken.slice(MOCK_PATIENT_REFRESH_PREFIX.length).trim();
  return id || null;
}

/* -------------------------------------------------------------------------- */
/*                Shared Mock Appointments, Doctors & Slots State             */
/* -------------------------------------------------------------------------- */

export const MOCK_PATIENT_NUMERIC_ID = 1;

const INITIAL_MOCK_APPOINTMENTS: readonly PatientAppointment[] = [
  {
    id: 101,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 201,
    availabilitySlotId: 301,
    appointmentDate: "2026-12-04",
    startTime: "10:00:00",
    endTime: "10:30:00",
    consultationType: "VIRTUAL",
    status: "APPROVED",
    reasonForVisit: "Follow-up review for seasonal allergy management",
    meetingLink: "https://meet.jit.si/healbytes-demo-room-101",
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: MOCK_PATIENT_NUMERIC_ID,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 201,
      fullName: "Dr. Kavita Rao",
      email: "kavita.rao@healbytes.demo",
      phone: "+919800000301",
    },
    createdAt: "2026-11-29T09:15:00.000Z",
    updatedAt: "2026-11-29T11:30:00.000Z",
  },
  {
    id: 102,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 202,
    availabilitySlotId: 304,
    appointmentDate: "2026-12-09",
    startTime: "15:30:00",
    endTime: "16:00:00",
    consultationType: "IN_PERSON",
    status: "PENDING",
    reasonForVisit: "Annual preventive blood pressure check",
    meetingLink: null,
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: MOCK_PATIENT_NUMERIC_ID,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 202,
      fullName: "Dr. Rohan Mehta",
      email: "rohan.mehta@healbytes.demo",
      phone: "+919800000302",
    },
    createdAt: "2026-11-30T14:20:00.000Z",
    updatedAt: "2026-11-30T14:20:00.000Z",
  },
  {
    id: 103,
    patientId: MOCK_PATIENT_NUMERIC_ID,
    doctorId: 203,
    availabilitySlotId: 290,
    appointmentDate: "2026-11-18",
    startTime: "11:00:00",
    endTime: "11:30:00",
    consultationType: "VIRTUAL",
    status: "COMPLETED",
    reasonForVisit: "Routine general wellness consultation",
    meetingLink: "https://meet.jit.si/healbytes-demo-room-103",
    rejectionReason: null,
    rescheduleRequestedDate: null,
    rescheduleRequestedTime: null,
    patient: {
      id: MOCK_PATIENT_NUMERIC_ID,
      fullName: "Ananya Patel",
      email: "ananya.patient@healbytes.demo",
      phone: "+919800000201",
    },
    doctor: {
      id: 203,
      fullName: "Dr. Priya Nair",
      email: "priya.nair@healbytes.demo",
      phone: "+919800000303",
    },
    createdAt: "2026-11-12T08:00:00.000Z",
    updatedAt: "2026-11-18T11:35:00.000Z",
  },
];

const INITIAL_MOCK_DOCTOR_SLOTS: readonly PatientDoctorAvailableSlot[] = [
  {
    id: 301,
    doctorId: 201,
    date: "2026-12-04",
    startTime: "10:00:00",
    endTime: "10:30:00",
    slotDuration: 30,
    status: "BOOKED",
    createdAt: "2026-11-28T08:00:00.000Z",
  },
  {
    id: 302,
    doctorId: 201,
    date: "2026-12-06",
    startTime: "11:00:00",
    endTime: "11:30:00",
    slotDuration: 30,
    status: "AVAILABLE",
    createdAt: "2026-11-28T08:00:00.000Z",
  },
  {
    id: 303,
    doctorId: 201,
    date: "2026-12-07",
    startTime: "14:00:00",
    endTime: "14:30:00",
    slotDuration: 30,
    status: "AVAILABLE",
    createdAt: "2026-11-28T08:00:00.000Z",
  },
  {
    id: 304,
    doctorId: 202,
    date: "2026-12-09",
    startTime: "15:30:00",
    endTime: "16:00:00",
    slotDuration: 30,
    status: "REQUESTED",
    createdAt: "2026-11-29T08:00:00.000Z",
  },
  {
    id: 305,
    doctorId: 202,
    date: "2026-12-10",
    startTime: "16:00:00",
    endTime: "16:30:00",
    slotDuration: 30,
    status: "AVAILABLE",
    createdAt: "2026-11-29T08:00:00.000Z",
  },
  {
    id: 290,
    doctorId: 203,
    date: "2026-11-18",
    startTime: "11:00:00",
    endTime: "11:30:00",
    slotDuration: 30,
    status: "BOOKED",
    createdAt: "2026-11-10T08:00:00.000Z",
  },
  {
    id: 306,
    doctorId: 203,
    date: "2026-12-12",
    startTime: "09:30:00",
    endTime: "10:00:00",
    slotDuration: 30,
    status: "AVAILABLE",
    createdAt: "2026-11-30T08:00:00.000Z",
  },
];

const MOCK_DOCTOR_SUMMARIES: readonly Omit<
  PatientDoctorSummary,
  "availableSlots"
>[] = [
  {
    id: 1,
    userId: 201,
    fullName: "Dr. Kavita Rao",
    email: "kavita.rao@healbytes.demo",
    phone: "+919800000301",
    specialization: "Allergy & Immunology",
    qualification: "MBBS, MD (Pulmonology)",
    experienceYears: 11,
    consultationFee: 750,
    profileImage: null,
    bio: "Specialist in seasonal allergies, asthma, and respiratory care.",
    clinicAddress: "14 CareWell Medical Center, Indiranagar, Bengaluru",
    consultationModes: ["VIRTUAL", "IN_PERSON"],
    verificationStatus: "VERIFIED",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-25T00:00:00.000Z",
  },
  {
    id: 2,
    userId: 202,
    fullName: "Dr. Rohan Mehta",
    email: "rohan.mehta@healbytes.demo",
    phone: "+919800000302",
    specialization: "Cardiology",
    qualification: "MBBS, MD, DM (Cardiology)",
    experienceYears: 14,
    consultationFee: 900,
    profileImage: null,
    bio: "Preventive cardiologist focused on hypertension and lipid management.",
    clinicAddress: "101 HeartCare Plaza, Koramangala, Bengaluru",
    consultationModes: ["IN_PERSON", "VIRTUAL"],
    verificationStatus: "VERIFIED",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-25T00:00:00.000Z",
  },
  {
    id: 3,
    userId: 203,
    fullName: "Dr. Priya Nair",
    email: "priya.nair@healbytes.demo",
    phone: "+919800000303",
    specialization: "General Medicine",
    qualification: "MBBS, MD",
    experienceYears: 9,
    consultationFee: 600,
    profileImage: null,
    bio: "Primary care physician for preventive checkups and chronic conditions.",
    clinicAddress: "45 Metro Health Clinic, Jayanagar, Bengaluru",
    consultationModes: ["VIRTUAL", "IN_PERSON"],
    verificationStatus: "VERIFIED",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-25T00:00:00.000Z",
  },
];

let mockAppointmentsState: PatientAppointment[] =
  INITIAL_MOCK_APPOINTMENTS.map((item) => structuredClone(item));

let mockDoctorSlotsState: PatientDoctorAvailableSlot[] =
  INITIAL_MOCK_DOCTOR_SLOTS.map((item) => structuredClone(item));

export function getMockPatientAppointments(): PatientAppointment[] {
  return mockAppointmentsState.map((item) => structuredClone(item));
}

export function setMockPatientAppointments(
  nextAppointments: readonly PatientAppointment[]
): void {
  mockAppointmentsState = nextAppointments.map((item) => structuredClone(item));
}

export function getMockDoctorSlots(): PatientDoctorAvailableSlot[] {
  return mockDoctorSlotsState.map((item) => structuredClone(item));
}

export function setMockDoctorSlots(
  nextSlots: readonly PatientDoctorAvailableSlot[]
): void {
  mockDoctorSlotsState = nextSlots.map((item) => structuredClone(item));
}

function getAvailableSlotsForDoctor(doctorId: number): PatientDoctorAvailableSlot[] {
  return mockDoctorSlotsState
    .filter(
      (slot) => slot.doctorId === doctorId && slot.status === "AVAILABLE"
    )
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = a.startTime.localeCompare(b.startTime);
      if (timeCmp !== 0) return timeCmp;
      return a.id - b.id;
    })
    .map((slot) => structuredClone(slot));
}

export function getMockDoctorSummaries(): PatientDoctorSummary[] {
  return MOCK_DOCTOR_SUMMARIES.map((doctor) => ({
    ...structuredClone(doctor),
    availableSlots: getAvailableSlotsForDoctor(doctor.userId),
  }));
}

export function getMockDoctorSummaryById(
  doctorId: number
): PatientDoctorSummary | null {
  const doctor = MOCK_DOCTOR_SUMMARIES.find((item) => item.userId === doctorId);
  if (!doctor) return null;

  return {
    ...structuredClone(doctor),
    availableSlots: getAvailableSlotsForDoctor(doctorId),
  };
}

export function resetMockPatientAppointmentsState(): void {
  mockAppointmentsState = INITIAL_MOCK_APPOINTMENTS.map((item) =>
    structuredClone(item)
  );
  mockDoctorSlotsState = INITIAL_MOCK_DOCTOR_SLOTS.map((item) =>
    structuredClone(item)
  );
}
