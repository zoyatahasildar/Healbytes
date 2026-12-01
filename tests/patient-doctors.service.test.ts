import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { ApiClientError } from "@/services/api/client";
import {
  createMockPatientToken,
  MOCK_PATIENT_NUMERIC_ID,
  resetMockPatientAppointmentsState,
} from "@/services/mock/mockPatientStore";
import { mockPatientAppointmentsAdapter } from "@/services/patient-appointments/patient-appointments.mock.adapter";
import { apiPatientDoctorsAdapter } from "@/services/patient-doctors/patient-doctors.api.adapter";
import { mockPatientDoctorsAdapter } from "@/services/patient-doctors/patient-doctors.mock.adapter";
import { patientDoctorsService } from "@/services/patient-doctors/patient-doctors.service";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const SAMPLE_DOCTOR_DTO = {
  id: 1,
  user_id: 201,
  full_name: "Dr. Kavita Rao",
  email: "kavita.rao@healbytes.demo",
  phone: "+919800000301",
  specialization: "Allergy & Immunology",
  qualification: "MBBS, MD",
  experience_years: 11,
  consultation_fee: "750.00",
  profile_image: null,
  bio: "Respiratory and allergy specialist.",
  clinic_address: "14 CareWell Plaza, Bengaluru",
  consultation_modes: ["VIRTUAL", "IN_PERSON"],
  verification_status: "VERIFIED",
  available_slots: [
    {
      id: 302,
      date: "2026-12-06",
      start_time: "11:00:00",
      end_time: "11:30:00",
      slot_duration: 30,
      status: "AVAILABLE",
    },
  ],
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-20T00:00:00.000Z",
};

const SAMPLE_SLOT_DTO = {
  id: 302,
  doctor_id: 201,
  date: "2026-12-06",
  start_time: "11:00:00",
  end_time: "11:30:00",
  slot_duration: 30,
  status: "AVAILABLE",
  created_at: "2026-11-28T08:00:00.000Z",
};

const originalFetch = globalThis.fetch;

beforeEach(() => {
  resetMockPatientAppointmentsState();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetMockPatientAppointmentsState();
});

describe("apiPatientDoctorsAdapter", () => {
  it("lists doctors publicly without patient authentication", async () => {
    const calls: Array<{ url: string; authHeader: string | null }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        authHeader: headers.get("Authorization"),
      });
      return jsonResponse([SAMPLE_DOCTOR_DTO], 200);
    }) as typeof fetch;

    const result = await apiPatientDoctorsAdapter.listDoctors({
      skip: 0,
      limit: 20,
    });

    assert.equal(result.success, true);
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].userId, 201);
    assert.equal(result.data[0].consultationFee, 750);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].authHeader, null);
    assert.ok(calls[0].url.endsWith("/doctors?skip=0&limit=20"));
  });

  it("serializes search query parameters and maps doctor results", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return jsonResponse([SAMPLE_DOCTOR_DTO], 200);
    }) as typeof fetch;

    const result = await apiPatientDoctorsAdapter.searchDoctors({
      name: "  Kavita ",
      specialization: " Allergy ",
      minFee: 500,
      maxFee: 1000,
      consultationMode: "VIRTUAL",
      availableDate: "2026-12-06",
    });

    assert.equal(result.data.length, 1);
    const parsed = new URL(urls[0]);
    assert.equal(parsed.pathname.endsWith("/doctors/search"), true);
    assert.equal(parsed.searchParams.get("name"), "Kavita");
    assert.equal(parsed.searchParams.get("specialization"), "Allergy");
    assert.equal(parsed.searchParams.get("min_fee"), "500");
    assert.equal(parsed.searchParams.get("max_fee"), "1000");
    assert.equal(parsed.searchParams.get("consultation_mode"), "VIRTUAL");
    assert.equal(parsed.searchParams.get("available_date"), "2026-12-06");
  });

  it("fetches doctor detail and available slots publicly and validates doctor IDs", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/available-slots")) {
        return jsonResponse([SAMPLE_SLOT_DTO], 200);
      }
      return jsonResponse(SAMPLE_DOCTOR_DTO, 200);
    }) as typeof fetch;

    const detail = await apiPatientDoctorsAdapter.getDoctorById(201);
    assert.equal(detail.data.userId, 201);
    assert.equal(detail.data.availableSlots.length, 1);

    const slots = await apiPatientDoctorsAdapter.getDoctorAvailableSlots(201, {
      slotDate: "2026-12-06",
    });
    assert.equal(slots.data.length, 1);
    assert.equal(slots.data[0].id, 302);
    assert.ok(urls[1].endsWith("/doctors/201/available-slots?slot_date=2026-12-06"));

    await assert.rejects(
      () => apiPatientDoctorsAdapter.getDoctorById(0),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 400 &&
        err.code === "INVALID_DOCTOR_ID"
    );
  });

  it("rejects malformed doctor list, detail, and slot responses with 502", async () => {
    globalThis.fetch = (async () =>
      jsonResponse({ unexpected: true }, 200)) as typeof fetch;

    await assert.rejects(
      () => apiPatientDoctorsAdapter.listDoctors(),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.code === "INVALID_DOCTOR_RESPONSE"
    );

    globalThis.fetch = (async () =>
      jsonResponse([{ id: 1, user_id: 201 }], 200)) as typeof fetch;

    await assert.rejects(
      () => apiPatientDoctorsAdapter.searchDoctors(),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.code === "INVALID_DOCTOR_RESPONSE"
    );

    globalThis.fetch = (async () =>
      jsonResponse([{ id: 302, status: "AVAILABLE" }], 200)) as typeof fetch;

    await assert.rejects(
      () => apiPatientDoctorsAdapter.getDoctorAvailableSlots(201),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 502 &&
        err.code === "INVALID_SLOT_RESPONSE"
    );
  });
});

describe("mockPatientDoctorsAdapter & shared store synchronization", () => {
  it("supports public list, search filters, detail, and slot lookup without auth", async () => {
    const listed = await patientDoctorsService.listDoctors();
    assert.equal(listed.data.length, 3);

    const byFeeAndMode = await mockPatientDoctorsAdapter.searchDoctors({
      minFee: 700,
      maxFee: 800,
      consultationMode: "VIRTUAL",
    });
    assert.deepEqual(
      byFeeAndMode.data.map((d) => d.userId),
      [201]
    );

    const byDate = await mockPatientDoctorsAdapter.searchDoctors({
      availableDate: "2026-12-10",
    });
    assert.deepEqual(
      byDate.data.map((d) => d.userId),
      [202]
    );

    const detail = await mockPatientDoctorsAdapter.getDoctorById(201);
    assert.equal(detail.data.userId, 201);
    assert.deepEqual(
      detail.data.availableSlots.map((s) => s.id),
      [302, 303]
    );

    await assert.rejects(
      () => mockPatientDoctorsAdapter.getDoctorById(9999),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 404
    );
  });

  it("reflects slot status changes when a booking is created and resets deterministically", async () => {
    const token = createMockPatientToken(MOCK_PATIENT_NUMERIC_ID);

    const beforeSlots = await mockPatientDoctorsAdapter.getDoctorAvailableSlots(
      201
    );
    assert.deepEqual(
      beforeSlots.data.map((s) => s.id),
      [302, 303]
    );

    await mockPatientAppointmentsAdapter.createAppointment(
      {
        doctorId: 201,
        availabilitySlotId: 302,
        consultationType: "VIRTUAL",
        reasonForVisit: "Allergy checkup",
      },
      { token, role: "PATIENT" }
    );

    const afterSlots = await mockPatientDoctorsAdapter.getDoctorAvailableSlots(
      201
    );
    assert.deepEqual(
      afterSlots.data.map((s) => s.id),
      [303]
    );

    const doctorAfter = await mockPatientDoctorsAdapter.getDoctorById(201);
    assert.deepEqual(
      doctorAfter.data.availableSlots.map((s) => s.id),
      [303]
    );

    resetMockPatientAppointmentsState();
    const afterReset = await mockPatientDoctorsAdapter.getDoctorAvailableSlots(
      201
    );
    assert.deepEqual(
      afterReset.data.map((s) => s.id),
      [302, 303]
    );
  });
});
