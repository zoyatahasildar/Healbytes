import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  PatientProfileFormCard,
  PatientProfileSummaryCard,
  PatientProfileWorkspace,
} from "@/components/patient";
import { PATIENT_NAV_GROUPS, PATIENT_PAGE_META, PATIENT_ROUTES } from "@/constants";
import { PatientAuthContext } from "@/context";
import { toPatientProfileFormValues } from "@/lib/patient-profile.helpers";
import type { PatientProfile } from "@/types";

const SAMPLE_PROFILE: PatientProfile = {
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
  medicalNotes: "Seasonal allergy",
  createdAt: "2026-11-30T00:00:00.000Z",
  updatedAt: "2026-12-01T08:30:00.000Z",
};

describe("Patient Profile UI & navigation activation (SSR verification)", () => {
  it("enables Profile route in PATIENT_NAV_GROUPS and PATIENT_PAGE_META", () => {
    assert.equal(PATIENT_PAGE_META[PATIENT_ROUTES.profile]?.implemented, true);

    const profileNavItem = PATIENT_NAV_GROUPS.flatMap((g) => g.items).find(
      (item) => item.href === PATIENT_ROUTES.profile
    );
    assert.ok(profileNavItem);
    assert.equal(profileNavItem.disabled, undefined);
    assert.equal(profileNavItem.comingSoon, undefined);
  });

  it("renders PatientProfileSummaryCard with completeness, timestamps, and dirty indicator", () => {
    const cleanHtml = renderToStaticMarkup(
      <PatientProfileSummaryCard profile={SAMPLE_PROFILE} isDirty={false} />
    );
    assert.match(cleanHtml, /Ananya Patel/);
    assert.match(cleanHtml, /ananya\.patient@healbytes\.demo/);
    assert.match(cleanHtml, /100% Complete/);
    assert.match(cleanHtml, /8\/8 fields/);
    assert.match(cleanHtml, /Account Created/);
    assert.match(cleanHtml, /Last Updated/);
    assert.doesNotMatch(cleanHtml, /Unsaved changes/);

    const dirtyPartialHtml = renderToStaticMarkup(
      <PatientProfileSummaryCard
        profile={{
          ...SAMPLE_PROFILE,
          bloodGroup: undefined,
          address: undefined,
        }}
        isDirty={true}
      />
    );
    assert.match(dirtyPartialHtml, /75% Complete/);
    assert.match(dirtyPartialHtml, /Missing: Blood group, Address/);
    assert.match(dirtyPartialHtml, /Unsaved changes/);
  });

  it("renders PatientProfileFormCard states: read-only email, unknown options preserved, validation errors, saving, and feedback", () => {
    const formValues = toPatientProfileFormValues({
      ...SAMPLE_PROFILE,
      gender: "Non-binary",
      bloodGroup: "Bombay",
    });

    const loadedHtml = renderToStaticMarkup(
      <PatientProfileFormCard
        email={SAMPLE_PROFILE.email}
        values={formValues}
        fieldErrors={{
          fullName: "Full name must be at least 2 characters.",
          phoneNumber: "Enter a valid phone number (10 to 15 digits).",
        }}
        savedGender="Non-binary"
        savedBloodGroup="Bombay"
        hasExistingDateOfBirth={true}
        isDirty={true}
        isSaving={false}
        isRefreshing={false}
        formError="Please correct highlighted fields."
        successMessage="Your patient profile has been updated."
        onFieldChange={() => {}}
        onCancel={() => {}}
        onSubmit={() => {}}
      />
    );

    // Read-only email, never editable
    const emailInputMatch = loadedHtml.match(/<input[^>]*name="email"[^>]*>/);
    assert.ok(emailInputMatch, "Expected email input to render");
    assert.match(emailInputMatch[0], /disabled=""/);
    assert.match(emailInputMatch[0], /readOnly=""/i);
    assert.match(loadedHtml, /Primary account email is verified and read-only/);

    // Preserved unknown gender and blood group options
    assert.match(loadedHtml, /Non-binary \(saved\)/);
    assert.match(loadedHtml, /Bombay \(saved\)/);

    // Date of birth locked against unsupported clear when already set
    assert.match(loadedHtml, /cannot be cleared/);

    // Validation and feedback banners
    assert.match(loadedHtml, /Full name must be at least 2 characters/);
    assert.match(loadedHtml, /Enter a valid phone number/);
    assert.match(loadedHtml, /Please correct highlighted fields/);
    assert.match(loadedHtml, /Your patient profile has been updated/);
    assert.match(loadedHtml, /Cancel/);
    assert.match(loadedHtml, /Save Changes/);

    // No unsupported features invented
    assert.doesNotMatch(loadedHtml, /Change Password/i);
    assert.doesNotMatch(loadedHtml, /Upload Avatar/i);

    const savingHtml = renderToStaticMarkup(
      <PatientProfileFormCard
        email={SAMPLE_PROFILE.email}
        values={formValues}
        fieldErrors={{}}
        hasExistingDateOfBirth={true}
        isDirty={true}
        isSaving={true}
        isRefreshing={false}
        formError={null}
        successMessage={null}
        onFieldChange={() => {}}
        onCancel={() => {}}
        onSubmit={() => {}}
      />
    );
    assert.match(savingHtml, /animate-spin/);
    const fullNameInputMatch = savingHtml.match(
      /<input[^>]*name="fullName"[^>]*>/
    );
    assert.ok(fullNameInputMatch);
    assert.match(fullNameInputMatch[0], /disabled=""/);
    const submitButtonMatch = savingHtml.match(
      /<button[^>]*type="submit"[^>]*>/
    );
    assert.ok(submitButtonMatch);
    assert.match(submitButtonMatch[0], /disabled=""/);
  });

  it("renders PatientProfileWorkspace initial loading skeleton and Back/Refresh controls inside PatientAuthContext", () => {
    const html = renderToStaticMarkup(
      <PatientAuthContext.Provider
        value={{
          patient: SAMPLE_PROFILE,
          user: {
            id: "pat_demo_ananya",
            fullName: "Ananya Patel",
            email: "ananya.patient@healbytes.demo",
            phoneNumber: "+919800000201",
            role: "PATIENT",
            isActive: true,
            createdAt: "2026-11-30T00:00:00.000Z",
            updatedAt: "2026-12-01T08:30:00.000Z",
          },
          profile: SAMPLE_PROFILE,
          accessToken: "mock_hb_patient_token_pat_demo_ananya",
          isAuthenticated: true,
          isLoading: false,
          login: async () => {
            throw new Error("unused");
          },
          register: async () => {
            throw new Error("unused");
          },
          logout: async () => {},
          refreshProfile: async () => SAMPLE_PROFILE,
          syncPatientProfile: () => {},
        }}
      >
        <PatientProfileWorkspace />
      </PatientAuthContext.Provider>
    );

    assert.match(html, /Patient Profile/);
    assert.match(html, /Back to Dashboard/);
    assert.match(html, /href="\/patient\/dashboard"/);
    assert.match(html, /Refresh/);
    assert.match(html, /Ananya Patel/);
    assert.match(html, /animate-pulse/);
    assert.match(html, /Loading patient profile details/);
  });
});
