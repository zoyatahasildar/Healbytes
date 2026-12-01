"use client";

import * as React from "react";
import {
  Calendar,
  CheckCircle2,
  Mail,
  Phone,
  ShieldAlert,
  User,
} from "lucide-react";
import {
  getPatientBloodGroupOptions,
  getPatientGenderOptions,
} from "@/constants";
import type {
  PatientProfileField,
  PatientProfileFormValues,
  ValidationErrors,
} from "@/lib/validators";
import { Form, FormActions, FormSection } from "@/components/forms";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Textarea,
} from "@/components/ui";

export interface PatientProfileFormCardProps {
  email: string;
  values: PatientProfileFormValues;
  fieldErrors: ValidationErrors<PatientProfileField>;
  savedGender?: string;
  savedBloodGroup?: string;
  hasExistingDateOfBirth: boolean;
  isDirty: boolean;
  isSaving: boolean;
  isRefreshing: boolean;
  formError: string | null;
  successMessage: string | null;
  onFieldChange: <K extends PatientProfileField>(
    field: K,
    value: PatientProfileFormValues[K]
  ) => void;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}

export function PatientProfileFormCard({
  email,
  values,
  fieldErrors,
  savedGender,
  savedBloodGroup,
  hasExistingDateOfBirth,
  isDirty,
  isSaving,
  isRefreshing,
  formError,
  successMessage,
  onFieldChange,
  onCancel,
  onSubmit,
}: PatientProfileFormCardProps) {
  const dobInputRef = React.useCallback((node: HTMLInputElement | null) => {
    if (!node) return;
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    node.max = `${year}-${month}-${day}`;
  }, []);

  const genderOptions = React.useMemo(
    () => getPatientGenderOptions(savedGender ?? values.gender),
    [savedGender, values.gender]
  );

  const bloodGroupOptions = React.useMemo(
    () => getPatientBloodGroupOptions(savedBloodGroup ?? values.bloodGroup),
    [savedBloodGroup, values.bloodGroup]
  );

  const isFormDisabled = isSaving || isRefreshing;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Personal &amp; Health Profile</CardTitle>
          <CardDescription>
            Keep your contact information, emergency details, and medical notes
            current for upcoming consultations.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <Form onSubmit={onSubmit} noValidate>
          {formError && (
            <Alert variant="error" title="Could not save profile">
              {formError}
            </Alert>
          )}

          {successMessage && (
            <Alert variant="success" title="Profile updated">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {successMessage}
              </span>
            </Alert>
          )}

          <FormSection
            title="Personal & Contact Information"
            description="Your legal display name, primary phone number, and basic demographic details."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                name="fullName"
                value={values.fullName}
                onChange={(e) => onFieldChange("fullName", e.target.value)}
                placeholder="Ananya Patel"
                autoComplete="name"
                leftAddon={<User className="h-4 w-4" />}
                error={fieldErrors.fullName}
                disabled={isFormDisabled}
                wrapperClassName="sm:col-span-2"
                required
              />

              <Input
                label="Email Address"
                name="email"
                type="email"
                value={email}
                leftAddon={<Mail className="h-4 w-4" />}
                hint="Primary account email is verified and read-only."
                disabled
                readOnly
              />

              <Input
                label="Phone Number"
                name="phoneNumber"
                type="tel"
                value={values.phoneNumber}
                onChange={(e) => onFieldChange("phoneNumber", e.target.value)}
                placeholder="+91 98000 00201"
                autoComplete="tel"
                leftAddon={<Phone className="h-4 w-4" />}
                error={fieldErrors.phoneNumber}
                disabled={isFormDisabled}
                required
              />

              <Input
                ref={dobInputRef}
                label="Date of Birth"
                name="dateOfBirth"
                type="date"
                value={values.dateOfBirth}
                onChange={(e) => onFieldChange("dateOfBirth", e.target.value)}
                autoComplete="bday"
                leftAddon={<Calendar className="h-4 w-4" />}
                hint={
                  hasExistingDateOfBirth
                    ? "Saved date of birth can be updated, though it cannot be cleared."
                    : "Optional — must not be a future date."
                }
                error={fieldErrors.dateOfBirth}
                disabled={isFormDisabled}
                required={hasExistingDateOfBirth}
              />

              <Select
                label="Gender"
                name="gender"
                value={values.gender}
                onChange={(e) => onFieldChange("gender", e.target.value)}
                options={genderOptions}
                error={fieldErrors.gender}
                disabled={isFormDisabled}
              />
            </div>
          </FormSection>

          <FormSection
            title="Health & Emergency Information"
            description="Details shared with your care team during appointments and emergency coordination."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Blood Group"
                name="bloodGroup"
                value={values.bloodGroup}
                onChange={(e) => onFieldChange("bloodGroup", e.target.value)}
                options={bloodGroupOptions}
                error={fieldErrors.bloodGroup}
                disabled={isFormDisabled}
              />

              <Input
                label="Emergency Contact"
                name="emergencyContact"
                value={values.emergencyContact}
                onChange={(e) =>
                  onFieldChange("emergencyContact", e.target.value)
                }
                placeholder="Name and/or phone number"
                leftAddon={<ShieldAlert className="h-4 w-4" />}
                hint="Optional — max 100 characters."
                error={fieldErrors.emergencyContact}
                disabled={isFormDisabled}
              />

              <Textarea
                label="Home Address"
                name="address"
                rows={3}
                value={values.address}
                onChange={(e) => onFieldChange("address", e.target.value)}
                placeholder="Street address, city, state, and postal code"
                hint="Optional — max 500 characters."
                error={fieldErrors.address}
                disabled={isFormDisabled}
                wrapperClassName="sm:col-span-2"
              />

              <Textarea
                label="Medical Notes"
                name="medicalNotes"
                rows={4}
                value={values.medicalNotes}
                onChange={(e) => onFieldChange("medicalNotes", e.target.value)}
                placeholder="Allergies, ongoing medications, chronic conditions, or care preferences..."
                hint="Optional — helpful clinical context for your doctors."
                error={fieldErrors.medicalNotes}
                disabled={isFormDisabled}
                wrapperClassName="sm:col-span-2"
              />
            </div>
          </FormSection>

          <FormActions>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={!isDirty || isFormDisabled}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSaving}
              disabled={!isDirty || isRefreshing}
            >
              Save Changes
            </Button>
          </FormActions>
        </Form>
      </CardContent>
    </Card>
  );
}
