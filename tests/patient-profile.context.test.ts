import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  applySyncedPatientProfile,
  persistPatientSession,
  readStoredPatientSession,
} from "@/context/PatientAuthContext";
import { PATIENT_SESSION_STORAGE_KEY } from "@/services/patient-auth/patient-auth.service";
import type { PatientAuthSession, PatientProfile } from "@/types";

const DOCTOR_SESSION_STORAGE_KEY = "healbytes_doctor_auth_session_v1";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

const INITIAL_SESSION: PatientAuthSession = {
  accessToken: "pat_access_1",
  refreshToken: "pat_refresh_1",
  tokenType: "bearer",
  expiresIn: 3600,
  user: {
    id: 42,
    fullName: "Ananya Patel",
    email: "ananya@healbytes.demo",
    phoneNumber: "+919800000201",
    role: "PATIENT",
    isActive: true,
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
  },
  profile: {
    id: 1,
    userId: 42,
    fullName: "Ananya Patel",
    email: "ananya@healbytes.demo",
    phoneNumber: "+919800000201",
    bloodGroup: "O+",
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
  },
};

describe("PatientAuthContext profile synchronization & storage isolation", () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: new MemoryStorage(),
      sessionStorage: new MemoryStorage(),
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("synchronizes profile, user fullName, and phoneNumber without replacing tokens", () => {
    const nextProfile: PatientProfile = {
      ...INITIAL_SESSION.profile,
      fullName: "Ananya Sharma",
      phoneNumber: "+919800000888",
      bloodGroup: "A+",
      medicalNotes: "Updated notes",
      updatedAt: "2026-12-01T14:00:00.000Z",
    };

    const synced = applySyncedPatientProfile(INITIAL_SESSION, nextProfile);
    assert.ok(synced);
    assert.equal(synced.accessToken, "pat_access_1");
    assert.equal(synced.refreshToken, "pat_refresh_1");
    assert.equal(synced.profile.fullName, "Ananya Sharma");
    assert.equal(synced.profile.bloodGroup, "A+");
    assert.equal(synced.profile.medicalNotes, "Updated notes");
    assert.equal(synced.user.fullName, "Ananya Sharma");
    assert.equal(synced.user.phoneNumber, "+919800000888");
    assert.equal(synced.user.updatedAt, "2026-12-01T14:00:00.000Z");

    // Ignores mismatched userId to prevent cross-user contamination.
    const mismatched = applySyncedPatientProfile(INITIAL_SESSION, {
      ...nextProfile,
      userId: 999,
    });
    assert.equal(mismatched, INITIAL_SESSION);
  });

  it("persists synced session to localStorage or sessionStorage per rememberMe and never touches Doctor Portal storage", () => {
    const win = (
      globalThis as unknown as {
        window: { localStorage: Storage; sessionStorage: Storage };
      }
    ).window;

    win.localStorage.setItem(
      DOCTOR_SESSION_STORAGE_KEY,
      JSON.stringify({ token: "doctor_tok", doctor: { role: "DOCTOR" } })
    );

    const nextProfile: PatientProfile = {
      ...INITIAL_SESSION.profile,
      fullName: "Ananya Remembered",
      phoneNumber: "+919800000555",
    };
    const synced = applySyncedPatientProfile(INITIAL_SESSION, nextProfile);
    assert.ok(synced);

    // rememberMe = true -> localStorage
    persistPatientSession(synced, true);
    assert.ok(win.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY));
    assert.equal(win.sessionStorage.getItem(PATIENT_SESSION_STORAGE_KEY), null);
    assert.equal(readStoredPatientSession()?.rememberMe, true);
    assert.equal(
      readStoredPatientSession()?.session.user.fullName,
      "Ananya Remembered"
    );

    // rememberMe = false -> sessionStorage
    persistPatientSession(synced, false);
    assert.equal(win.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY), null);
    assert.ok(win.sessionStorage.getItem(PATIENT_SESSION_STORAGE_KEY));
    assert.equal(readStoredPatientSession()?.rememberMe, false);

    // Doctor Portal storage remains completely untouched.
    assert.equal(
      win.localStorage.getItem(DOCTOR_SESSION_STORAGE_KEY),
      JSON.stringify({ token: "doctor_tok", doctor: { role: "DOCTOR" } })
    );
  });
});
