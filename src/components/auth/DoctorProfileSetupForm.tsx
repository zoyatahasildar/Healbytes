"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Building2,
  FileBadge2,
  LogOut,
  Stethoscope,
} from "lucide-react";
import { DOCTOR_ROUTES, MEDICAL_SPECIALIZATIONS } from "@/constants";
import { useAuth } from "@/hooks";
import {
  validateProfileSetupForm,
  type DoctorProfileSetupField,
  type DoctorProfileSetupFormValues,
  type ValidationErrors,
} from "@/lib/validators";
import { Form } from "@/components/forms";
import {
  Alert,
  Button,
  Input,
  Select,
  Textarea,
} from "@/components/ui";

export function DoctorProfileSetupForm() {
  const router = useRouter();
  const { doctor, completeProfileSetup, logout } = useAuth();

  const [values, setValues] = React.useState<DoctorProfileSetupFormValues>({
    specialization: doctor?.specialization ?? "",
    qualifications: doctor?.qualifications ?? "",
    yearsOfExperience:
      doctor?.yearsOfExperience !== undefined
        ? String(doctor.yearsOfExperience)
        : "",
    consultationFee:
      doctor?.consultationFee !== undefined
        ? String(doctor.consultationFee)
        : "",
    bio: doctor?.bio ?? "",
    licenseNumber: doctor?.licenseNumber ?? "",
    hospitalAffiliation: doctor?.hospitalAffiliation ?? "",
  });

  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<DoctorProfileSetupField>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const updateField = <K extends DoctorProfileSetupField>(
    field: K,
    value: DoctorProfileSetupFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const errors = validateProfileSetupForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await completeProfileSetup({
        specialization: values.specialization,
        qualifications: values.qualifications.trim(),
        yearsOfExperience: Number(values.yearsOfExperience),
        consultationFee: Number(values.consultationFee),
        bio: values.bio.trim(),
        licenseNumber: values.licenseNumber.trim(),
        hospitalAffiliation: values.hospitalAffiliation.trim() || undefined,
      });

      setSuccessMessage(
        "Clinical profile completed! Redirecting to your doctor dashboard..."
      );
      router.replace(DOCTOR_ROUTES.dashboard);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save your profile setup right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.replace(DOCTOR_ROUTES.login);
  };

  return (
    <Form onSubmit={handleSubmit} noValidate>
      {doctor && (
        <Alert variant="info" title={`Welcome, ${doctor.fullName}`}>
          Complete your medical license verification details below to unlock the
          HealBytes Doctor Dashboard.
        </Alert>
      )}

      {formError && (
        <Alert variant="error" title="Could not complete profile setup">
          {formError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Profile ready">
          {successMessage}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Medical License Number"
          name="licenseNumber"
          value={values.licenseNumber}
          onChange={(e) => updateField("licenseNumber", e.target.value)}
          placeholder="e.g., HB-MD-48210"
          leftAddon={<FileBadge2 className="h-4 w-4" />}
          error={fieldErrors.licenseNumber}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Clinic / Hospital Affiliation"
          name="hospitalAffiliation"
          value={values.hospitalAffiliation}
          onChange={(e) => updateField("hospitalAffiliation", e.target.value)}
          placeholder="Optional primary practice"
          leftAddon={<Building2 className="h-4 w-4" />}
          error={fieldErrors.hospitalAffiliation}
          disabled={isSubmitting}
        />

        <Select
          label="Medical Specialization"
          name="specialization"
          value={values.specialization}
          onChange={(e) => updateField("specialization", e.target.value)}
          placeholder="Select specialization"
          options={MEDICAL_SPECIALIZATIONS}
          error={fieldErrors.specialization}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Qualifications"
          name="qualifications"
          value={values.qualifications}
          onChange={(e) => updateField("qualifications", e.target.value)}
          placeholder="e.g., MBBS, MD"
          leftAddon={<Award className="h-4 w-4" />}
          error={fieldErrors.qualifications}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Years of Experience"
          type="number"
          name="yearsOfExperience"
          min={0}
          max={65}
          step={1}
          value={values.yearsOfExperience}
          onChange={(e) => updateField("yearsOfExperience", e.target.value)}
          placeholder="e.g., 8"
          leftAddon={<Stethoscope className="h-4 w-4" />}
          error={fieldErrors.yearsOfExperience}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Consultation Fee (INR ₹)"
          type="number"
          name="consultationFee"
          min={0}
          max={10000}
          step="0.01"
          value={values.consultationFee}
          onChange={(e) => updateField("consultationFee", e.target.value)}
          placeholder="e.g., 800"
          leftAddon={<span className="text-xs font-semibold">₹</span>}
          error={fieldErrors.consultationFee}
          disabled={isSubmitting}
          required
        />

        <Textarea
          label="Professional Biography"
          name="bio"
          rows={4}
          value={values.bio}
          onChange={(e) => updateField("bio", e.target.value)}
          placeholder="Describe your clinical experience and areas of expertise..."
          hint={`${values.bio.trim().length} / 1000 characters (minimum 20)`}
          error={fieldErrors.bio}
          disabled={isSubmitting}
          wrapperClassName="sm:col-span-2"
          required
        />
      </div>

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          leftIcon={<LogOut className="h-4 w-4" />}
          onClick={handleSignOut}
          disabled={isSubmitting}
        >
          Sign Out
        </Button>

        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          className="sm:min-w-[220px]"
        >
          Complete Setup &amp; Continue
        </Button>
      </div>
    </Form>
  );
}
