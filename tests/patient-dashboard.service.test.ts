import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { ApiClientError } from "@/services/api/client";
import { PATIENT_SESSION_STORAGE_KEY } from "@/services/patient-auth/patient-auth.service";
import { apiPatientDashboardAdapter } from "@/services/patient-dashboard/patient-dashboard.api.adapter";
import {
  mockPatientDashboardAdapter,
  resetMockPatientDashboardState,
} from "@/services/patient-dashboard/patient-dashboard.mock.adapter";
import { patientDashboardService } from "@/services/patient-dashboard/patient-dashboard.service";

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

const SAMPLE_APPOINTMENT_DTO = {
  id: 101,
  patient_id: 1,
  doctor_id: 201,
  availability_slot_id: 301,
  appointment_date: "2026-12-08",
  start_time: "10:00:00",
  end_time: "10:30:00",
  consultation_type: "VIRTUAL",
  status: "APPROVED",
  reason_for_visit: "Follow-up",
  meeting_link: "https://meet.jit.si/healbytes-test-101",
  rejection_reason: null,
  reschedule_requested_date: null,
  reschedule_requested_time: null,
  patient: {
    id: 1,
    full_name: "Ananya Patel",
    email: "ananya.patient@healbytes.demo",
    phone: "+919800000201",
  },
  doctor: {
    id: 201,
    full_name: "Dr. Kavita Rao",
    email: "kavita.rao@healbytes.demo",
    phone: "+919800000301",
  },
  created_at: "2026-12-01T08:00:00.000Z",
  updated_at: "2026-12-01T08:00:00.000Z",
};

const SAMPLE_RECORD_DTO = {
  id: 401,
  patient_id: 1,
  uploaded_by: 1,
  appointment_id: 101,
  title: "CBC Lab Report",
  description: null,
  file_url: "/uploads/cbc-401.pdf",
  file_type: "application/pdf",
  file_size: 2048,
  created_at: "2026-12-01T09:00:00.000Z",
};

const SAMPLE_PRESCRIPTION_DTO = {
  id: 501,
  doctor_id: 201,
  patient_id: 1,
  appointment_id: 101,
  diagnosis: "Seasonal allergy",
  medicines: [
    {
      name: "Cetirizine 10mg",
      dosage: "1 tab",
      frequency: "Daily",
      duration: "7 days",
      instructions: null,
    },
  ],
  dosage_instructions: null,
  duration: "7 days",
  additional_notes: null,
  doctor: {
    id: 201,
    full_name: "Dr. Kavita Rao",
    specialization: "General Medicine",
    qualification: "MBBS, MD",
  },
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
};

const SAMPLE_NOTIFICATION_DTO = {
  id: 601,
  user_id: 1,
  title: "Appointment Approved",
  message: "Your consultation is confirmed.",
  notification_type: "APPOINTMENT_APPROVED",
  related_entity_id: 101,
  related_entity_type: "appointment",
  is_read: false,
  created_at: "2026-12-01T10:05:00.000Z",
};

const SAMPLE_PAYMENT_DTO = {
  id: 701,
  appointment_id: 101,
  patient_id: 1,
  doctor_id: 201,
  amount: "750.50",
  currency: "INR",
  gateway: "razorpay",
  gateway_order_id: "order_1",
  gateway_payment_id: "pay_1",
  status: "SUCCESS",
  payment_method: "upi",
  paid_at: "2026-12-01T10:10:00.000Z",
  created_at: "2026-12-01T10:08:00.000Z",
  updated_at: "2026-12-01T10:10:00.000Z",
};

const SAMPLE_CONVERSATION_DTO = {
  conversation_id: "conv_1_201",
  other_user_id: 201,
  other_user_name: "Dr. Kavita Rao",
  other_user_role: "DOCTOR",
  appointment_id: 101,
  last_message: "See you at 10 AM.",
  last_message_at: "2026-12-01T10:12:00.000Z",
  unread_count: 2,
};

describe("apiPatientDashboardAdapter", () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    const localStorage = new MemoryStorage();
    const sessionStorage = new MemoryStorage();
    (globalThis as { window?: unknown }).window = {
      localStorage,
      sessionStorage,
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

  it("rejects missing token with 401 and non-PATIENT roles with 403", async () => {
    await assert.rejects(
      () => apiPatientDashboardAdapter.getDashboardSnapshot({ token: "" }),
      (err: unknown) =>
        err instanceof ApiClientError && err.statusCode === 401
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.getDashboardSnapshot({
          token: "tok",
          role: "DOCTOR",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );
  });

  it("maps all 6 backend DTO sections to camelCase domain models", async () => {
    const requestedUrls: string[] = [];
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requestedUrls.push(url);
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer valid_pat_token");

      if (url.endsWith("/appointments/my")) {
        return jsonResponse([SAMPLE_APPOINTMENT_DTO]);
      }
      if (url.endsWith("/medical-records/my")) {
        return jsonResponse([SAMPLE_RECORD_DTO]);
      }
      if (url.endsWith("/prescriptions/my")) {
        return jsonResponse([SAMPLE_PRESCRIPTION_DTO]);
      }
      if (url.endsWith("/notifications")) {
        return jsonResponse([SAMPLE_NOTIFICATION_DTO]);
      }
      if (url.endsWith("/payments/my")) {
        return jsonResponse([SAMPLE_PAYMENT_DTO]);
      }
      if (url.endsWith("/messages/conversations")) {
        return jsonResponse([SAMPLE_CONVERSATION_DTO]);
      }
      return jsonResponse({ message: "Not found" }, 404);
    };

    const snapshot = await apiPatientDashboardAdapter.getDashboardSnapshot({
      token: "valid_pat_token",
      role: "PATIENT",
    });

    assert.equal(requestedUrls.length, 6);
    assert.equal(snapshot.appointments.status, "fulfilled");
    assert.equal(snapshot.appointments.data?.[0].doctor?.fullName, "Dr. Kavita Rao");
    assert.equal(snapshot.medicalRecords.status, "fulfilled");
    assert.equal(snapshot.medicalRecords.data?.[0].fileSize, 2048);
    assert.equal(snapshot.prescriptions.status, "fulfilled");
    assert.equal(
      snapshot.prescriptions.data?.[0].doctor?.specialization,
      "General Medicine"
    );
    assert.equal(snapshot.notifications.status, "fulfilled");
    assert.equal(snapshot.notifications.data?.[0].isRead, false);
    assert.equal(snapshot.payments.status, "fulfilled");
    assert.equal(snapshot.payments.data?.[0].amount, 750.5);
    assert.equal(snapshot.conversations.status, "fulfilled");
    assert.equal(snapshot.conversations.data?.[0].unreadCount, 2);
  });

  it("preserves fulfilled sections when other sections fail or return malformed payloads", async () => {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/appointments/my")) {
        return jsonResponse([SAMPLE_APPOINTMENT_DTO]);
      }
      if (url.endsWith("/medical-records/my")) {
        return jsonResponse({ message: "Storage outage" }, 503);
      }
      if (url.endsWith("/prescriptions/my")) {
        return jsonResponse([{ invalid: true }]);
      }
      if (url.endsWith("/notifications")) {
        return jsonResponse([]);
      }
      if (url.endsWith("/payments/my")) {
        return jsonResponse({ not: "an-array" });
      }
      if (url.endsWith("/messages/conversations")) {
        return jsonResponse([SAMPLE_CONVERSATION_DTO]);
      }
      return jsonResponse({}, 404);
    };

    const snapshot = await apiPatientDashboardAdapter.getDashboardSnapshot({
      token: "valid_pat_token",
      role: "PATIENT",
    });

    assert.equal(snapshot.appointments.status, "fulfilled");
    assert.equal(snapshot.appointments.data?.length, 1);

    assert.equal(snapshot.notifications.status, "fulfilled");
    assert.deepEqual(snapshot.notifications.data, []);

    assert.equal(snapshot.conversations.status, "fulfilled");
    assert.equal(snapshot.conversations.data?.length, 1);

    // Failed and malformed sections are NEVER converted to empty arrays
    assert.equal(snapshot.medicalRecords.status, "rejected");
    assert.equal(snapshot.medicalRecords.data, null);
    assert.equal(snapshot.medicalRecords.error?.statusCode, 503);

    assert.equal(snapshot.prescriptions.status, "rejected");
    assert.equal(snapshot.prescriptions.data, null);
    assert.equal(snapshot.prescriptions.error?.statusCode, 502);

    assert.equal(snapshot.payments.status, "rejected");
    assert.equal(snapshot.payments.data, null);
    assert.equal(snapshot.payments.error?.statusCode, 502);
  });

  it("deduplicates simultaneous 401 token refreshes and retries only 401 sections", async () => {
    let refreshCalls = 0;
    const callCounts: Record<string, number> = {};

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const path = new URL(url).pathname;
      callCounts[path] = (callCounts[path] ?? 0) + 1;
      const auth = new Headers(init?.headers).get("Authorization");

      if (auth === "Bearer expired_token") {
        return jsonResponse({ message: "Token expired" }, 401);
      }

      if (url.endsWith("/appointments/my")) return jsonResponse([SAMPLE_APPOINTMENT_DTO]);
      if (url.endsWith("/medical-records/my")) return jsonResponse([]);
      if (url.endsWith("/prescriptions/my")) return jsonResponse([]);
      if (url.endsWith("/notifications")) return jsonResponse([SAMPLE_NOTIFICATION_DTO]);
      if (url.endsWith("/payments/my")) return jsonResponse([]);
      if (url.endsWith("/messages/conversations")) return jsonResponse([]);
      return jsonResponse({}, 404);
    };

    const refreshAccessToken = async () => {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return "fresh_token";
    };

    const [snapshot, notifResp] = await Promise.all([
      apiPatientDashboardAdapter.getDashboardSnapshot({
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken,
      }),
      apiPatientDashboardAdapter.getNotifications({
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken,
      }),
    ]);

    assert.equal(refreshCalls, 1);
    assert.equal(snapshot.appointments.status, "fulfilled");
    assert.equal(notifResp.data.length, 1);
  });

  it("throws 401 when all sections remain unauthorized after refresh", async () => {
    globalThis.fetch = async () =>
      jsonResponse({ message: "Session revoked" }, 401);

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.getDashboardSnapshot({
          token: "expired_token",
          role: "PATIENT",
          refreshAccessToken: async () => "still_bad_token",
        }),
      (err: unknown) =>
        err instanceof ApiClientError && err.statusCode === 401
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
          id: 1,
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
          userId: 1,
          fullName: "Ananya Patel",
          email: "ananya.patient@healbytes.demo",
          phoneNumber: "+919800000201",
        },
      })
    );

    const originalUseMock = process.env.NEXT_PUBLIC_USE_MOCK_AUTH;
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        return jsonResponse({ message: "Invalid refresh token" }, 401);
      }
      return jsonResponse({ message: "Unauthorized" }, 401);
    };

    try {
      await assert.rejects(
        () =>
          apiPatientDashboardAdapter.getDashboardSnapshot({
            token: "expired_token",
            role: "PATIENT",
          }),
        (err: unknown) =>
          err instanceof ApiClientError && err.statusCode === 401
      );
    } finally {
      if (originalUseMock === undefined) {
        delete process.env.NEXT_PUBLIC_USE_MOCK_AUTH;
      } else {
        process.env.NEXT_PUBLIC_USE_MOCK_AUTH = originalUseMock;
      }
    }

    // Note: when NEXT_PUBLIC_USE_MOCK_AUTH defaults to mock, mock refresh fails on "bad_refresh"
    // with 401 and clearStoredPatientSession removes the stored key.
    assert.equal(win.localStorage.getItem(PATIENT_SESSION_STORAGE_KEY), null);
  });

  it("handles notification mutations and validates notification responses", async () => {
    const calls: Array<{ method: string; url: string }> = [];
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ method, url });

      if (url.endsWith("/notifications/601/read") && method === "PATCH") {
        return jsonResponse({ ...SAMPLE_NOTIFICATION_DTO, is_read: true });
      }
      if (url.endsWith("/notifications/read-all") && method === "PATCH") {
        return jsonResponse({ success: true, message: "Marked 1 as read." });
      }
      if (url.endsWith("/notifications/999/read") && method === "PATCH") {
        return jsonResponse({ message: "Notification not found." }, 404);
      }
      return jsonResponse({}, 404);
    };

    const one = await apiPatientDashboardAdapter.markNotificationAsRead(601, {
      token: "valid_pat_token",
      role: "PATIENT",
    });
    assert.equal(one.data.isRead, true);

    const all = await apiPatientDashboardAdapter.markAllNotificationsAsRead({
      token: "valid_pat_token",
      role: "PATIENT",
    });
    assert.equal(all.success, true);

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.markNotificationAsRead(999, {
          token: "valid_pat_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 404
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.markNotificationAsRead(0, {
          token: "valid_pat_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 400
    );

    assert.equal(calls[0].method, "PATCH");
    assert.ok(calls[0].url.endsWith("/notifications/601/read"));
    assert.equal(calls[1].method, "PATCH");
    assert.ok(calls[1].url.endsWith("/notifications/read-all"));
  });

  it("downloads prescription PDFs via authenticated fetch, sanitizes filename, and rejects bad payloads", async () => {
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const auth = new Headers(init?.headers).get("Authorization");

      if (url.endsWith("/prescriptions/501/pdf")) {
        if (auth === "Bearer expired_token") {
          return jsonResponse({ detail: "Expired" }, 401);
        }
        assert.equal(auth, "Bearer fresh_token");
        return new Response("%PDF-1.4 demo", {
          status: 200,
          headers: {
            "content-type": "application/pdf",
            "content-disposition": 'attachment; filename="../../rx-501.pdf"',
          },
        });
      }

      if (url.endsWith("/prescriptions/502/pdf")) {
        return new Response("<html>not pdf</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }

      if (url.endsWith("/prescriptions/503/pdf")) {
        return new Response(new Uint8Array(), {
          status: 200,
          headers: { "content-type": "application/pdf" },
        });
      }

      return jsonResponse({ message: "Not found" }, 404);
    };

    const result = await apiPatientDashboardAdapter.downloadPrescriptionPdf(
      501,
      {
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken: async () => "fresh_token",
      }
    );
    assert.equal(result.filename, ".._.._rx-501.pdf");
    assert.ok(result.blob.size > 0);

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(502, {
          token: "fresh_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(503, {
          token: "fresh_token",
          role: "PATIENT",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 502
    );
  });

  it("parses nested error.message/error.code, top-level message, detail, and malformed error payloads on PDF failure", async () => {
    let refreshCalls = 0;

    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const auth = new Headers(init?.headers).get("Authorization");

      if (url.endsWith("/prescriptions/601/pdf")) {
        return jsonResponse(
          {
            success: false,
            error: {
              code: "FORBIDDEN",
              message: "You are not authorized to download this prescription.",
            },
          },
          403
        );
      }

      if (url.endsWith("/prescriptions/602/pdf")) {
        return jsonResponse(
          {
            message: "Top-level prescription error",
            code: "TOP_LEVEL_CODE",
          },
          404
        );
      }

      if (url.endsWith("/prescriptions/603/pdf")) {
        return jsonResponse({ detail: "FastAPI detail message" }, 404);
      }

      if (url.endsWith("/prescriptions/604/pdf")) {
        return new Response("not valid json", {
          status: 500,
          statusText: "Internal Server Error",
          headers: { "content-type": "application/json" },
        });
      }

      if (url.endsWith("/prescriptions/605/pdf")) {
        return new Response(null, {
          status: 502,
          statusText: "",
        });
      }

      if (url.endsWith("/prescriptions/606/pdf")) {
        if (auth === "Bearer expired_token") {
          return jsonResponse(
            {
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "Access token expired.",
              },
            },
            401
          );
        }
        assert.equal(auth, "Bearer refreshed_token");
        return new Response("%PDF-1.4 refreshed", {
          status: 200,
          headers: { "content-type": "application/pdf" },
        });
      }

      return jsonResponse({}, 404);
    };

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(601, {
          token: "valid_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "FORBIDDEN" &&
        err.message === "You are not authorized to download this prescription."
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(602, {
          token: "valid_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 404 &&
        err.code === "TOP_LEVEL_CODE" &&
        err.message === "Top-level prescription error"
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(603, {
          token: "valid_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 404 &&
        err.code === undefined &&
        err.message === "FastAPI detail message"
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(604, {
          token: "valid_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 500 &&
        err.message === "Internal Server Error"
    );

    await assert.rejects(
      () =>
        apiPatientDashboardAdapter.downloadPrescriptionPdf(605, {
          token: "valid_token",
          role: "PATIENT",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.message === "Failed to download prescription PDF."
    );

    const refreshedResult =
      await apiPatientDashboardAdapter.downloadPrescriptionPdf(606, {
        token: "expired_token",
        role: "PATIENT",
        refreshAccessToken: async () => {
          refreshCalls += 1;
          return "refreshed_token";
        },
      });
    assert.equal(refreshCalls, 1);
    assert.equal(refreshedResult.filename, "healbytes-prescription-606.pdf");
    assert.ok(refreshedResult.blob.size > 0);
  });
});

describe("mockPatientDashboardAdapter & patientDashboardService", () => {
  beforeEach(() => {
    resetMockPatientDashboardState();
  });

  it("supports populated, empty, and partial_error scenarios and rejects doctor tokens", async () => {
    await assert.rejects(
      () =>
        mockPatientDashboardAdapter.getDashboardSnapshot({
          token: "mock_hb_token_doc_demo_verified",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 403 &&
        err.code === "ROLE_MISMATCH"
    );

    await assert.rejects(
      () =>
        patientDashboardService.getDashboardSnapshot({
          token: "mock_hb_patient_token_pat_demo_ananya",
          role: "DOCTOR",
        }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 403
    );

    const populated = await patientDashboardService.getDashboardSnapshot({
      token: "mock_hb_patient_token_pat_demo_ananya",
      role: "PATIENT",
      mockScenario: "populated",
    });
    assert.equal(populated.appointments.status, "fulfilled");
    assert.ok((populated.appointments.data?.length ?? 0) > 0);

    const empty = await patientDashboardService.getDashboardSnapshot({
      token: "mock_hb_patient_token_pat_demo_ananya",
      role: "PATIENT",
      mockScenario: "empty",
    });
    assert.deepEqual(empty.appointments.data, []);
    assert.deepEqual(empty.medicalRecords.data, []);
    assert.deepEqual(empty.prescriptions.data, []);
    assert.deepEqual(empty.notifications.data, []);

    const partial = await patientDashboardService.getDashboardSnapshot({
      token: "mock_hb_patient_token_pat_demo_ananya",
      role: "PATIENT",
      mockScenario: "partial_error",
    });
    assert.equal(partial.appointments.status, "fulfilled");
    assert.equal(partial.medicalRecords.status, "rejected");
    assert.equal(partial.medicalRecords.data, null);
    assert.equal(partial.payments.status, "rejected");
  });

  it("supports mock notification mutations and mock prescription PDF download", async () => {
    const token = "mock_hb_patient_token_pat_demo_ananya";

    const updated = await patientDashboardService.markNotificationAsRead(601, {
      token,
      role: "PATIENT",
    });
    assert.equal(updated.data.isRead, true);

    const allRes = await patientDashboardService.markAllNotificationsAsRead({
      token,
      role: "PATIENT",
    });
    assert.equal(allRes.success, true);

    const after = await patientDashboardService.getNotifications({
      token,
      role: "PATIENT",
    });
    assert.equal(after.data.every((n) => n.isRead), true);

    const pdf = await patientDashboardService.downloadPrescriptionPdf(501, {
      token,
      role: "PATIENT",
    });
    assert.equal(pdf.filename, "healbytes-prescription-501.pdf");
    assert.ok(pdf.blob.size > 0);
  });
});
