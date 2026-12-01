import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { mapApiFieldErrors } from "@/components/auth/patient-auth-helpers";
import { PATIENT_PROFILE_API_FIELD_MAP } from "@/lib/patient-profile.helpers";
import { ApiClientError } from "@/services/api/client";
import { PATIENT_SESSION_STORAGE_KEY } from "@/services/patient-auth/patient-auth.service";
import { apiPatientProfileAdapter } from "@/services/patient-profile/patient-profile.api.adapter";
import { mapPatientProfile } from "@/services/patient-profile/patient-profile.mapper";
import { mockPatientProfileAdapter } from "@/services/patient-profile/patient-profile.mock.adapter";
import { patientProfileService } from "@/services/patient-profile/patient-profile.service";
import type { PatientProfile } from "@/types";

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const SAMPLE_BACKEND_PROFILE = {
  id: 1,
  user_id: 42,
  full_name: "Ananya Patel",
  email: "ananya.patient@healbytes.demo",
  phone: "+919800000201",
  date_of_birth: "1995-05-14",
  gender: "Female",
  blood_group: "O+",
  address: "12 Green Park, Bengaluru",
  emergency_contact: "+919800000901",
  medical_notes: "No known drug allergies",
  created_at: "2026-11-30T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
};

describe("apiPatientProfileAdapter", () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: new MemoryStorage(),
      sessionStorage: new MemoryStorage(),
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it("maps backend profile DTOs and normalizes empty optional values", () => {
    const mapped = mapPatientProfile({
      ...SAMPLE_BACKEND_PROFILE,
      date_of_birth: null,
      gender: "",
      blood_group: "   ",
      address: null,
      emergency_contact: "",
      medical_notes: null,
    });

    assert.equal(mapped.id, 1);
    assert.equal(mapped.userId, 42);
    assert.equal(mapped.fullName, "Ananya Patel");
    assert.equal(mapped.phoneNumber, "+919800000201");
    assert.equal(mapped.dateOfBirth, undefined);
    assert.equal(mapped.gender, undefined);
    assert.equal(mapped.bloodGroup, undefined);
    assert.equal(mapped.address, undefined);
    assert.equal(mapped.emergencyContact, undefined);
    assert.equal(mapped.medicalNotes, undefined);
  });

  it("enforces authentication token presence and PATIENT role", async () => {
    await assert.rejects(
      () => apiPatientProfileAdapter.getProfile({ token: "" }),
      (err: unknown) =>
        err instanceof ApiClientError && err.statusCode === 401
    );

    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "tok",
          role: "DOCTOR",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );

    await assert.rejects(
      () =>
        patientProfileService.updateProfile(
          { fullName: "Dr Test" },
          { token: "tok", role: "DOCTOR" }
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );
  });

  it("fetches and updates profile via authenticated API endpoints and validates responses", async () => {
    const requests: Array<{ method: string; url: string; body?: unknown }> = [];

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const auth = new Headers(init?.headers).get("Authorization");
      assert.equal(auth, "Bearer pat_token");

      const parsedBody =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({ method, url, body: parsedBody });

      if (url.endsWith("/patients/me/profile") && method === "GET") {
        return jsonResponse(SAMPLE_BACKEND_PROFILE);
      }

      if (url.endsWith("/patients/me/profile") && method === "PUT") {
        return jsonResponse({
          ...SAMPLE_BACKEND_PROFILE,
          full_name: "Ananya Sharma",
          medical_notes: "Lactose intolerant",
          updated_at: "2026-12-01T10:00:00.000Z",
        });
      }

      return jsonResponse({}, 404);
    };

    const fetched = await apiPatientProfileAdapter.getProfile({
      token: "pat_token",
      role: "PATIENT",
    });
    assert.equal(fetched.data.fullName, "Ananya Patel");
    assert.equal(fetched.data.medicalNotes, "No known drug allergies");

    const updated = await apiPatientProfileAdapter.updateProfile(
      {
        fullName: "  Ananya Sharma ",
        phoneNumber: "+919800000201",
        dateOfBirth: "1995-05-14",
        gender: "Female",
        bloodGroup: "O+",
        address: "12 Green Park, Bengaluru",
        emergencyContact: "+919800000901",
        medicalNotes: "Lactose intolerant",
      },
      {
        token: "pat_token",
        role: "PATIENT",
        baselineProfile: fetched.data,
      }
    );

    assert.equal(updated.data.fullName, "Ananya Sharma");
    assert.equal(updated.data.medicalNotes, "Lactose intolerant");
    assert.equal(requests[1].method, "PUT");
    assert.deepEqual(requests[1].body, {
      full_name: "Ananya Sharma",
      medical_notes: "Lactose intolerant",
    });
  });

  it("rejects malformed backend profile payloads with 502", async () => {
    globalThis.fetch = async () =>
      jsonResponse({ id: 1, user_id: 42, full_name: "" });

    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "pat_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.code === "INVALID_PROFILE_RESPONSE"
    );
  });

  it("refreshes once on 401 and retries GET and PUT requests", async () => {
    let refreshCalls = 0;

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const auth = new Headers(init?.headers).get("Authorization");

      if (auth === "Bearer expired_token") {
        return jsonResponse({ message: "Token expired" }, 401);
      }
      assert.equal(auth, "Bearer fresh_token");

      if (url.endsWith("/patients/me/profile") && method === "GET") {
        return jsonResponse(SAMPLE_BACKEND_PROFILE);
      }
      if (url.endsWith("/patients/me/profile") && method === "PUT") {
        return jsonResponse({
          ...SAMPLE_BACKEND_PROFILE,
          full_name: "Ananya Updated",
        });
      }
      return jsonResponse({}, 404);
    };

    const refreshAccessToken = async () => {
      refreshCalls += 1;
      return "fresh_token";
    };

    const fetched = await apiPatientProfileAdapter.getProfile({
      token: "expired_token",
      role: "PATIENT",
      refreshAccessToken,
    });
    assert.equal(fetched.data.fullName, "Ananya Patel");
    assert.equal(refreshCalls, 1);

    const updated = await apiPatientProfileAdapter.updateProfile(
      { fullName: "Ananya Updated" },
      {
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken,
      }
    );
    assert.equal(updated.data.fullName, "Ananya Updated");
    assert.equal(refreshCalls, 2);
  });

  it("maps 422 FastAPI validation errors and propagates 403, 404, 500, and network errors", async () => {
    let mode: "422" | "403" | "404" | "500" | "network" = "422";

    globalThis.fetch = async () => {
      if (mode === "network") {
        throw new TypeError("Network connection failed");
      }
      if (mode === "422") {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "Request validation failed.",
              details: [
                {
                  field: "body.full_name",
                  message: "String should have at least 2 characters",
                  type: "string_too_short",
                },
                {
                  field: "body.phone",
                  message: "Phone format rejected",
                  type: "value_error",
                },
              ],
            },
          },
          422
        );
      }
      if (mode === "403") {
        return jsonResponse(
          {
            success: false,
            error: { code: "FORBIDDEN", message: "Permission denied" },
          },
          403
        );
      }
      if (mode === "404") {
        return jsonResponse(
          {
            success: false,
            error: { code: "NOT_FOUND", message: "Patient profile not found." },
          },
          404
        );
      }
      return jsonResponse(
        {
          success: false,
          error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "An unexpected internal server error occurred.",
          },
        },
        500
      );
    };

    try {
      await apiPatientProfileAdapter.updateProfile(
        { fullName: "Ananya Patel" },
        { token: "pat_token", role: "PATIENT" }
      );
      assert.fail("Expected 422 error");
    } catch (err) {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.statusCode, 422);
      const mappedFields = mapApiFieldErrors(err, PATIENT_PROFILE_API_FIELD_MAP);
      assert.deepEqual(mappedFields, {
        fullName: "String should have at least 2 characters",
        phoneNumber: "Phone format rejected",
      });
    }

    mode = "403";
    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "pat_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 403
    );

    mode = "404";
    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "pat_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 404
    );

    mode = "500";
    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "pat_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 500
    );

    mode = "network";
    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "pat_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.code === "NETWORK_ERROR" &&
        err.statusCode === 0
    );
  });

  it("clears stored patient session when fallback refresh fails with 401", async () => {
    const win = (globalThis as unknown as { window: { localStorage: Storage } })
      .window;
    win.localStorage.setItem(
      PATIENT_SESSION_STORAGE_KEY,
      JSON.stringify({
        accessToken: "expired_token",
        refreshToken: "bad_refresh",
        tokenType: "bearer",
        user: {
          id: 42,
          fullName: "Ananya Patel",
          email: "ananya.patient@healbytes.demo",
          phoneNumber: "+919800000201",
          role: "PATIENT",
          isActive: true,
          createdAt: "2026-12-01T00:00:00.000Z",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
        profile: {
          id: 1,
          userId: 42,
          fullName: "Ananya Patel",
          email: "ananya.patient@healbytes.demo",
          phoneNumber: "+919800000201",
        } satisfies PatientProfile,
      })
    );

    globalThis.fetch = async () =>
      jsonResponse({ message: "Unauthorized" }, 401);

    await assert.rejects(
      () =>
        apiPatientProfileAdapter.getProfile({
          token: "expired_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 401
    );

    assert.equal(win.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY), null);
  });
});

describe("mockPatientProfileAdapter & patientProfileService", () => {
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

  it("reads and updates mock patient profile and rejects doctor tokens or invalid payloads", async () => {
    const token = "mock_hb_patient_token_pat_demo_ananya";

    await assert.rejects(
      () =>
        mockPatientProfileAdapter.getProfile({
          token: "mock_hb_token_doc_demo_verified",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );

    const initial = await patientProfileService.getProfile({
      token,
      role: "PATIENT",
    });
    assert.equal(initial.data.fullName, "Ananya Patel");

    await assert.rejects(
      () =>
        patientProfileService.updateProfile(
          { fullName: "   " },
          { token, role: "PATIENT", baselineProfile: initial.data }
        ),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );

    const updated = await patientProfileService.updateProfile(
      {
        fullName: "Ananya Patel-Rao",
        phoneNumber: "+919800000999",
        medicalNotes: "Mild dust allergy",
      },
      {
        token,
        role: "PATIENT",
        baselineProfile: initial.data,
      }
    );
    assert.equal(updated.data.fullName, "Ananya Patel-Rao");
    assert.equal(updated.data.phoneNumber, "+919800000999");
    assert.equal(updated.data.medicalNotes, "Mild dust allergy");

    const reloaded = await patientProfileService.getProfile({
      token,
      role: "PATIENT",
    });
    assert.equal(reloaded.data.fullName, "Ananya Patel-Rao");
    assert.equal(reloaded.data.medicalNotes, "Mild dust allergy");
  });
});
