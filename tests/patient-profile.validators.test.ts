import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getPatientBloodGroupOptions,
  getPatientGenderOptions,
} from "@/constants/patient-profile";
import {
  isPatientProfileFormDirty,
  toPatientProfileFormValues,
} from "@/lib/patient-profile.helpers";
import {
  isValidPastOrTodayDate,
  validatePatientProfileForm,
  type PatientProfileFormValues,
} from "@/lib/validators";
import { ApiClientError } from "@/services/api/client";
import { buildBackendPatientProfileUpdatePayload } from "@/services/patient-profile/patient-profile.mapper";
import type { PatientProfile } from "@/types";

const BASE_PROFILE: PatientProfile = {
  id: 10,
  userId: 42,
  fullName: "Ananya Patel",
  email: "ananya@healbytes.demo",
  phoneNumber: "+919800000201",
  dateOfBirth: "1995-05-14",
  gender: "Female",
  bloodGroup: "O+",
  address: "12 Green Park, Bengaluru",
  emergencyContact: "Rohan Patel +919800000901",
  medicalNotes: "Penicillin allergy",
  createdAt: "2026-11-30T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const VALID_FORM_VALUES: PatientProfileFormValues = {
  fullName: "Ananya Patel",
  phoneNumber: "+919800000201",
  dateOfBirth: "1995-05-14",
  gender: "Female",
  bloodGroup: "O+",
  address: "12 Green Park, Bengaluru",
  emergencyContact: "Rohan Patel +919800000901",
  medicalNotes: "Penicillin allergy",
};

describe("Patient Profile validators & payload construction", () => {
  it("validates required fields and backend max-length boundaries", () => {
    assert.deepEqual(
      validatePatientProfileForm(VALID_FORM_VALUES, {
        hasExistingDateOfBirth: true,
        referenceDate: new Date("2026-12-01T12:00:00Z"),
      }),
      {}
    );

    const tooShortName = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      fullName: " A ",
    });
    assert.match(tooShortName.fullName ?? "", /at least 2 characters/);

    const maxNameOk = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      fullName: "A".repeat(150),
    });
    assert.equal(maxNameOk.fullName, undefined);

    const tooLongName = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      fullName: "A".repeat(151),
    });
    assert.match(tooLongName.fullName ?? "", /not exceed 150 characters/);

    const tooLongPhone = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      phoneNumber: "+91" + "9".repeat(28),
    });
    assert.match(tooLongPhone.phoneNumber ?? "", /not exceed 30 characters/);

    const invalidPhoneDigits = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      phoneNumber: "1234567",
    });
    assert.match(
      invalidPhoneDigits.phoneNumber ?? "",
      /10 to 15 digits/
    );

    const boundaryErrors = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      gender: "g".repeat(31),
      bloodGroup: "b".repeat(11),
      emergencyContact: "e".repeat(101),
      address: "a".repeat(501),
      medicalNotes: "m".repeat(5000),
    });
    assert.match(boundaryErrors.gender ?? "", /30 characters/);
    assert.match(boundaryErrors.bloodGroup ?? "", /10 characters/);
    assert.match(boundaryErrors.emergencyContact ?? "", /100 characters/);
    assert.match(boundaryErrors.address ?? "", /500 characters/);
    assert.equal(boundaryErrors.medicalNotes, undefined);
  });

  it("rejects whitespace-only full names and phone numbers in form validation and payload builder", () => {
    const formErrors = validatePatientProfileForm({
      ...VALID_FORM_VALUES,
      fullName: "     ",
      phoneNumber: "   \t  ",
    });
    assert.match(formErrors.fullName ?? "", /required/);
    assert.match(formErrors.phoneNumber ?? "", /required/);

    assert.throws(
      () =>
        buildBackendPatientProfileUpdatePayload({
          fullName: "   ",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 422 &&
        Boolean(err.details?.full_name)
    );

    assert.throws(
      () =>
        buildBackendPatientProfileUpdatePayload({
          phoneNumber: "   \n ",
        }),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.statusCode === 422 &&
        Boolean(err.details?.phone)
    );
  });

  it("validates date of birth calendar bounds, future rejection, and disallows clearing existing DOB", () => {
    const ref = new Date(2026, 11, 1, 12, 0, 0); // Dec 1, 2026

    assert.equal(isValidPastOrTodayDate("2026-12-01", ref), true);
    assert.equal(isValidPastOrTodayDate("2026-12-02", ref), false);
    assert.equal(isValidPastOrTodayDate("2020-02-30", ref), false);
    assert.equal(isValidPastOrTodayDate("1995-05-14", ref), true);

    const futureErrors = validatePatientProfileForm(
      {
        ...VALID_FORM_VALUES,
        dateOfBirth: "2026-12-02",
      },
      { referenceDate: ref }
    );
    assert.match(futureErrors.dateOfBirth ?? "", /not in the future/);

    const clearedExistingDobErrors = validatePatientProfileForm(
      {
        ...VALID_FORM_VALUES,
        dateOfBirth: "",
      },
      { hasExistingDateOfBirth: true, referenceDate: ref }
    );
    assert.match(
      clearedExistingDobErrors.dateOfBirth ?? "",
      /cannot be cleared once set/
    );

    const emptyDobWhenUnsetErrors = validatePatientProfileForm(
      {
        ...VALID_FORM_VALUES,
        dateOfBirth: "",
      },
      { hasExistingDateOfBirth: false, referenceDate: ref }
    );
    assert.equal(emptyDobWhenUnsetErrors.dateOfBirth, undefined);
  });

  it("constructs safe PUT payloads omitting unchanged, undefined, null, and empty date_of_birth values", () => {
    // Only changed fields are emitted; fullName & phoneNumber are trimmed.
    const partialPayload = buildBackendPatientProfileUpdatePayload(
      {
        fullName: "  Ananya Sharma  ",
        phoneNumber: " +919800000201 ",
        dateOfBirth: "1995-05-14",
        gender: "Female",
        bloodGroup: "O+",
        address: "12 Green Park, Bengaluru",
        emergencyContact: "Rohan Patel +919800000901",
        medicalNotes: "Updated note",
      },
      BASE_PROFILE
    );
    assert.deepEqual(partialPayload, {
      full_name: "Ananya Sharma",
      medical_notes: "Updated note",
    });

    // Empty dateOfBirth, undefined fields, and null runtime inputs are never emitted.
    const unsafeRuntimeInput = {
      fullName: "  Meera Nair ",
      phoneNumber: undefined,
      dateOfBirth: "",
      gender: null,
      bloodGroup: "",
      address: undefined,
      emergencyContact: "",
      medicalNotes: null,
    } as unknown as Parameters<typeof buildBackendPatientProfileUpdatePayload>[0];

    const sanitizedPayload =
      buildBackendPatientProfileUpdatePayload(unsafeRuntimeInput);
    assert.deepEqual(sanitizedPayload, {
      full_name: "Meera Nair",
    });
    assert.equal("date_of_birth" in sanitizedPayload, false);
    assert.equal("gender" in sanitizedPayload, false);
    assert.equal("medical_notes" in sanitizedPayload, false);

    // Clearing an optional text field relative to baseline uses "" (never null).
    const clearedAddressPayload = buildBackendPatientProfileUpdatePayload(
      {
        ...VALID_FORM_VALUES,
        address: "",
      },
      BASE_PROFILE
    );
    assert.deepEqual(clearedAddressPayload, { address: "" });
  });

  it("normalizes empty optional fields for display, detects dirty state, and preserves unknown gender/blood-group values", () => {
    const formValues = toPatientProfileFormValues({
      ...BASE_PROFILE,
      dateOfBirth: undefined,
      gender: "   ",
      bloodGroup: undefined,
      medicalNotes: "",
    });
    assert.equal(formValues.dateOfBirth, "");
    assert.equal(formValues.gender, "");
    assert.equal(formValues.bloodGroup, "");
    assert.equal(formValues.medicalNotes, "");

    assert.equal(isPatientProfileFormDirty(formValues, formValues), false);
    assert.equal(
      isPatientProfileFormDirty(
        { ...formValues, medicalNotes: "Asthma" },
        formValues
      ),
      true
    );

    const genderOpts = getPatientGenderOptions("Non-binary");
    assert.equal(
      genderOpts.some((opt) => opt.value === "Non-binary"),
      true
    );

    const bloodOpts = getPatientBloodGroupOptions("Rh-null");
    assert.equal(
      bloodOpts.some((opt) => opt.value === "Rh-null"),
      true
    );
  });
});
