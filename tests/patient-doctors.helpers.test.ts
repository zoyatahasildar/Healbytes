import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DOCTOR_LIST_MAX_LIMIT,
  groupDoctorSlotsByDate,
  isDoctorSlotInPast,
  isPositiveIntegerId,
  isSameDayPastSlot,
  isSupportedConsultationMode,
  normalizeDoctorDiscoveryFilters,
  normalizeDoctorListParams,
  normalizeDoctorSearchParams,
  PATIENT_BOOKING_REASON_MAX_LENGTH,
  serializeAvailableSlotsQueryParams,
  serializeDoctorListQueryParams,
  serializeDoctorSearchQueryParams,
  toDoctorDirectoryItem,
  validateBookingReason,
  validateConsultationMode,
  validateCreateAppointmentRequest,
  validateDoctorFeeRange,
  validateDoctorId,
} from "@/lib/patient-doctors.helpers";
import { ApiClientError } from "@/services/api/client";
import type { PatientDoctorAvailableSlot, PatientDoctorSummary } from "@/types";

describe("patient-doctors.helpers", () => {
  it("validates positive integer doctor IDs", () => {
    assert.equal(isPositiveIntegerId(201), true);
    assert.equal(validateDoctorId(201).valid, true);

    for (const invalid of [0, -1, 1.5, Number.NaN, Infinity]) {
      assert.equal(isPositiveIntegerId(invalid), false);
      const res = validateDoctorId(invalid);
      assert.equal(res.valid, false);
      assert.ok(res.error);
    }
  });

  it("normalizes search and discovery filters", () => {
    assert.deepEqual(
      normalizeDoctorListParams({ skip: 10, limit: 25 }),
      { skip: 10, limit: 25 }
    );

    assert.deepEqual(
      normalizeDoctorSearchParams({
        name: "  Kavita  ",
        specialization: "   ",
        minFee: 500,
        maxFee: 1000,
        consultationMode: "virtual" as unknown as "VIRTUAL",
        availableDate: " 2026-12-06 ",
      }),
      {
        name: "Kavita",
        minFee: 500,
        maxFee: 1000,
        consultationMode: "VIRTUAL",
        availableDate: "2026-12-06",
      }
    );

    assert.deepEqual(
      normalizeDoctorDiscoveryFilters({
        query: "  Cardiology ",
        consultationMode: "ALL",
        minFee: 600,
      }),
      {
        name: "Cardiology",
        minFee: 600,
      }
    );
  });

  it("validates fee ranges (min_fee and max_fee)", () => {
    assert.equal(validateDoctorFeeRange(500, 1000).valid, true);
    assert.equal(validateDoctorFeeRange(500, 500).valid, true);
    assert.equal(validateDoctorFeeRange(0, undefined).valid, true);

    const negativeMin = validateDoctorFeeRange(-10, 500);
    assert.equal(negativeMin.valid, false);
    assert.ok(negativeMin.minFeeError);

    const negativeMax = validateDoctorFeeRange(100, -1);
    assert.equal(negativeMax.valid, false);
    assert.ok(negativeMax.maxFeeError);

    const inverted = validateDoctorFeeRange(900, 600);
    assert.equal(inverted.valid, false);
    assert.ok(inverted.rangeError);
  });

  it("serializes list, search, and available-slot query parameters and rejects invalid inputs", () => {
    assert.deepEqual(serializeDoctorListQueryParams({ skip: 0, limit: 20 }), {
      skip: 0,
      limit: 20,
    });
    assert.throws(
      () => serializeDoctorListQueryParams({ skip: -1 }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );
    assert.throws(
      () => serializeDoctorListQueryParams({ limit: DOCTOR_LIST_MAX_LIMIT + 1 }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );

    assert.deepEqual(
      serializeDoctorSearchQueryParams({
        name: "  Rohan ",
        specialization: " Cardiology ",
        minFee: 500,
        maxFee: 1200,
        consultationMode: "IN_PERSON",
        availableDate: "2026-12-10",
      }),
      {
        name: "Rohan",
        specialization: "Cardiology",
        min_fee: 500,
        max_fee: 1200,
        consultation_mode: "IN_PERSON",
        available_date: "2026-12-10",
      }
    );

    assert.throws(
      () => serializeDoctorSearchQueryParams({ minFee: 1000, maxFee: 500 }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );
    assert.throws(
      () => serializeDoctorSearchQueryParams({ availableDate: "2026-02-30" }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );

    assert.deepEqual(
      serializeAvailableSlotsQueryParams({ slotDate: " 2026-12-06 " }),
      { slot_date: "2026-12-06" }
    );
    assert.deepEqual(serializeAvailableSlotsQueryParams({}), {});
    assert.throws(
      () => serializeAvailableSlotsQueryParams({ slotDate: "not-a-date" }),
      (err: unknown) => err instanceof ApiClientError && err.statusCode === 422
    );
  });

  it("validates booking reason length (max 1000 chars) and full booking request", () => {
    assert.equal(validateBookingReason(undefined).valid, true);
    assert.equal(
      validateBookingReason("a".repeat(PATIENT_BOOKING_REASON_MAX_LENGTH)).valid,
      true
    );

    const tooLong = validateBookingReason(
      "a".repeat(PATIENT_BOOKING_REASON_MAX_LENGTH + 1)
    );
    assert.equal(tooLong.valid, false);
    assert.ok(tooLong.error);

    const validBooking = validateCreateAppointmentRequest(
      {
        doctorId: 201,
        availabilitySlotId: 302,
        consultationType: "VIRTUAL",
        reasonForVisit: "Routine allergy follow-up",
      },
      { supportedModes: ["VIRTUAL", "IN_PERSON"] }
    );
    assert.equal(validBooking.valid, true);

    const unsupportedMode = validateCreateAppointmentRequest(
      {
        doctorId: 201,
        availabilitySlotId: 302,
        consultationType: "IN_PERSON",
      },
      { supportedModes: ["VIRTUAL"] }
    );
    assert.equal(unsupportedMode.valid, false);
    assert.ok(unsupportedMode.consultationTypeError);
  });

  it("validates consultation modes against supported modes", () => {
    assert.equal(isSupportedConsultationMode("VIRTUAL"), true);
    assert.equal(isSupportedConsultationMode("IN_PERSON"), true);
    assert.equal(isSupportedConsultationMode("PHONE"), false);
    assert.equal(isSupportedConsultationMode("IN_PERSON", ["VIRTUAL"]), false);

    assert.equal(validateConsultationMode("VIRTUAL", ["VIRTUAL"]).valid, true);
    assert.equal(
      validateConsultationMode("IN_PERSON", ["VIRTUAL"]).valid,
      false
    );
  });

  it("detects past slots and same-day past slots without UTC drift", () => {
    const now = "2026-12-06T11:00:00";

    assert.equal(
      isDoctorSlotInPast(
        { date: "2026-12-05", startTime: "18:00:00" },
        { now }
      ),
      true
    );
    assert.equal(
      isSameDayPastSlot(
        { date: "2026-12-05", startTime: "18:00:00" },
        { now }
      ),
      false
    );

    // Same-day at exact start time or earlier is considered past
    assert.equal(
      isSameDayPastSlot(
        { date: "2026-12-06", startTime: "10:30:00" },
        { now }
      ),
      true
    );
    assert.equal(
      isSameDayPastSlot(
        { date: "2026-12-06", startTime: "11:00:00" },
        { now }
      ),
      true
    );
    assert.equal(
      isSameDayPastSlot(
        { date: "2026-12-06", startTime: "11:30:00" },
        { now }
      ),
      false
    );
  });

  it("groups slots by date chronologically with optional filtering", () => {
    const slots: PatientDoctorAvailableSlot[] = [
      {
        id: 3,
        doctorId: 201,
        date: "2026-12-07",
        startTime: "14:00:00",
        endTime: "14:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
      {
        id: 2,
        doctorId: 201,
        date: "2026-12-06",
        startTime: "12:00:00",
        endTime: "12:30:00",
        slotDuration: 30,
        status: "REQUESTED",
        createdAt: null,
      },
      {
        id: 1,
        doctorId: 201,
        date: "2026-12-06",
        startTime: "09:00:00",
        endTime: "09:30:00",
        slotDuration: 30,
        status: "AVAILABLE",
        createdAt: null,
      },
    ];

    const grouped = groupDoctorSlotsByDate(slots, {
      onlyAvailable: true,
      excludePast: true,
      now: "2026-12-06T08:00:00",
    });

    assert.equal(grouped.length, 2);
    assert.equal(grouped[0].date, "2026-12-06");
    assert.deepEqual(
      grouped[0].slots.map((s) => s.id),
      [1]
    );
    assert.equal(grouped[1].date, "2026-12-07");
    assert.deepEqual(
      grouped[1].slots.map((s) => s.id),
      [3]
    );
  });

  it("strips email and phone in toDoctorDirectoryItem and sets doctorId to userId", () => {
    const summary: PatientDoctorSummary = {
      id: 1,
      userId: 201,
      fullName: "Dr. Kavita Rao",
      email: "kavita.rao@healbytes.demo",
      phone: "+919800000301",
      specialization: "Allergy & Immunology",
      qualification: "MBBS, MD",
      experienceYears: 11,
      consultationFee: 750,
      profileImage: null,
      bio: null,
      clinicAddress: null,
      consultationModes: ["VIRTUAL"],
      verificationStatus: "VERIFIED",
      availableSlots: [],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-25T00:00:00.000Z",
    };

    const item = toDoctorDirectoryItem(summary);
    assert.equal(item.doctorId, 201);
    assert.equal(item.userId, 201);
    assert.equal("email" in item, false);
    assert.equal("phone" in item, false);
  });
});
