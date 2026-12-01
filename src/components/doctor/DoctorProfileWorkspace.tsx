"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  DollarSign,
  FileBadge2,
  Mail,
  Phone,
  Stethoscope,
  User,
} from "lucide-react";
import { DOCTOR_ROUTES, MEDICAL_SPECIALIZATIONS } from "@/constants";
import { useAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  validateDoctorProfileUpdateForm,
  type DoctorProfileUpdateField,
  type DoctorProfileUpdateFormValues,
  type ValidationErrors,
} from "@/lib/validators";
import { doctorProfileService } from "@/services";
import type { DoctorProfile } from "@/types";
import { Form, FormActions, FormSection } from "@/components/forms";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Avatar,
  Badge,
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

function toFormValues(
  profile: DoctorProfile | null
): DoctorProfileUpdateFormValues {
  return {
    fullName: profile?.fullName ?? "",
    phoneNumber: profile?.phoneNumber ?? "",
    specialization: profile?.specialization ?? "",
    qualifications: profile?.qualifications ?? "",
    licenseNumber: profile?.licenseNumber ?? "",
    hospitalAffiliation: profile?.hospitalAffiliation ?? "",
    yearsOfExperience:
      profile?.yearsOfExperience !== undefined
        ? String(profile.yearsOfExperience)
        : "",
    consultationFee:
      profile?.consultationFee !== undefined
        ? String(profile.consultationFee)
        : "",
    bio: profile?.bio ?? "",
  };
}

export function DoctorProfileWorkspace() {
  const { doctor, token, syncDoctorProfile } = useAuth();

  const [savedProfile, setSavedProfile] = React.useState<DoctorProfile | null>(
    doctor
  );
  const [values, setValues] = React.useState<DoctorProfileUpdateFormValues>(
    () => toFormValues(doctor)
  );
  const [isAvailable, setIsAvailable] = React.useState<boolean>(
    Boolean(doctor?.isAvailable)
  );
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<DoctorProfileUpdateField>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [isTogglingAvailability, setIsTogglingAvailability] =
    React.useState(false);

  const baselineValues = React.useMemo(
    () => toFormValues(savedProfile),
    [savedProfile]
  );

  const specializationOptions = React.useMemo(() => {
    const current = values.specialization.trim();
    if (
      !current ||
      MEDICAL_SPECIALIZATIONS.some((opt) => opt.value === current)
    ) {
      return MEDICAL_SPECIALIZATIONS;
    }
    return [{ label: current, value: current }, ...MEDICAL_SPECIALIZATIONS];
  }, [values.specialization]);

  const isDirty = React.useMemo(() => {
    if (env.useMockAuth && isAvailable !== Boolean(savedProfile?.isAvailable)) {
      return true;
    }
    const editableFields = (
      Object.keys(baselineValues) as DoctorProfileUpdateField[]
    ).filter(
      (key) =>
        env.useMockAuth ||
        (key !== "licenseNumber" && key !== "hospitalAffiliation")
    );
    return editableFields.some((key) => values[key] !== baselineValues[key]);
  }, [baselineValues, isAvailable, savedProfile?.isAvailable, values]);

  const hasLoadedProfileRef = React.useRef(false);

  React.useEffect(() => {
    if (!token || hasLoadedProfileRef.current) return;
    hasLoadedProfileRef.current = true;
    let active = true;

    async function loadProfile() {
      try {
        const response = await doctorProfileService.getProfile(token ?? undefined);
        if (!active) return;
        setSavedProfile(response.data);
        setValues(toFormValues(response.data));
        setIsAvailable(response.data.isAvailable);
        syncDoctorProfile(response.data);
      } catch (error) {
        if (!active) return;
        setFormError(
          error instanceof Error
            ? error.message
            : "Unable to load your doctor profile right now."
        );
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [syncDoctorProfile, token]);

  const updateField = <K extends DoctorProfileUpdateField>(
    field: K,
    value: DoctorProfileUpdateFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (successMessage) setSuccessMessage(null);
  };

  const handleReset = () => {
    setValues(toFormValues(savedProfile));
    setIsAvailable(Boolean(savedProfile?.isAvailable));
    setFieldErrors({});
    setFormError(null);
    setSuccessMessage(null);
  };

  const handleToggleAvailability = async () => {
    const nextAvailable = !isAvailable;
    setFormError(null);
    setSuccessMessage(null);
    setIsTogglingAvailability(true);

    try {
      const response = await doctorProfileService.setAvailability(
        nextAvailable,
        token ?? undefined
      );
      setSavedProfile(response.data);
      setIsAvailable(response.data.isAvailable);
      syncDoctorProfile(response.data);
      setSuccessMessage(
        response.message ||
          (response.data.isAvailable
            ? "You are now listed as accepting consultations."
            : "Consultation availability has been paused.")
      );
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to update availability status."
      );
    } finally {
      setIsTogglingAvailability(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const errors = validateDoctorProfileUpdateForm(values, {
      requireLicenseNumber: env.useMockAuth,
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const response = await doctorProfileService.updateProfile(
        {
          fullName: values.fullName.trim(),
          phoneNumber: values.phoneNumber.trim(),
          specialization: values.specialization,
          qualifications: values.qualifications.trim(),
          licenseNumber: values.licenseNumber.trim(),
          hospitalAffiliation: values.hospitalAffiliation.trim() || undefined,
          yearsOfExperience: Number(values.yearsOfExperience),
          consultationFee: Number(values.consultationFee),
          bio: values.bio.trim(),
          isAvailable,
        },
        token ?? undefined
      );

      setSavedProfile(response.data);
      setValues(toFormValues(response.data));
      setIsAvailable(response.data.isAvailable);
      syncDoctorProfile(response.data);
      setSuccessMessage(
        response.message || "Your clinical profile has been saved."
      );
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save profile changes right now. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const activeProfile = savedProfile ?? doctor;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor Profile"
        description="Manage your medical credentials, consultation fee, and practitioner details."
        actions={
          <Link
            href={DOCTOR_ROUTES.dashboard}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Dashboard
          </Link>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-4 pt-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={activeProfile?.fullName || "Doctor"} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {activeProfile?.fullName || "Doctor Account"}
                </h2>
                <Badge
                  variant={activeProfile?.isVerified ? "success" : "warning"}
                  dot
                >
                  {activeProfile?.isVerified
                    ? "Verified Practitioner"
                    : "Pending Verification"}
                </Badge>
                {isDirty && <Badge variant="primary">Unsaved changes</Badge>}
              </div>
              <p className="truncate text-sm text-slate-500">
                {activeProfile?.specialization || "Specialty not set"} •{" "}
                {activeProfile?.email || ""}
              </p>
            </div>
          </div>

          {env.useMockAuth ? (
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={isAvailable ? "teal" : "neutral"} dot>
                {isAvailable ? "Accepting Consultations" : "Availability Paused"}
              </Badge>
              <Button
                type="button"
                variant={isAvailable ? "outline" : "secondary"}
                size="sm"
                isLoading={isTogglingAvailability}
                disabled={isSaving}
                onClick={handleToggleAvailability}
              >
                {isAvailable ? "Pause Availability" : "Go Online"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={isAvailable ? "teal" : "neutral"} dot>
                {isAvailable ? "Upcoming Slots Open" : "No Upcoming Slots"}
              </Badge>
              <Link
                href={DOCTOR_ROUTES.availability}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Manage Availability
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Practitioner Information</CardTitle>
            <CardDescription>
              Keep your clinical details accurate for patient bookings and
              medical records.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <Form onSubmit={handleSubmit} noValidate>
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
              title="Personal & Contact"
              description="Your display name and contact phone number used for clinical notifications."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  name="fullName"
                  value={values.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                  placeholder="Dr. Elena Vance"
                  leftAddon={<User className="h-4 w-4" />}
                  error={fieldErrors.fullName}
                  disabled={isSaving}
                  wrapperClassName="sm:col-span-2"
                  required
                />

                <Input
                  label="Work Email"
                  name="email"
                  value={activeProfile?.email ?? ""}
                  leftAddon={<Mail className="h-4 w-4" />}
                  hint="Primary account email is verified and read-only."
                  disabled
                  readOnly
                />

                <Input
                  label="Phone Number"
                  type="tel"
                  name="phoneNumber"
                  value={values.phoneNumber}
                  onChange={(e) => updateField("phoneNumber", e.target.value)}
                  placeholder="+1 (555) 234-8910"
                  leftAddon={<Phone className="h-4 w-4" />}
                  error={fieldErrors.phoneNumber}
                  disabled={isSaving}
                  required
                />
              </div>
            </FormSection>

            <FormSection
              title="Credentials & Practice"
              description="Medical licensing, clinical specialty, and standard consultation rate."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Medical Specialization"
                  name="specialization"
                  value={values.specialization}
                  onChange={(e) =>
                    updateField("specialization", e.target.value)
                  }
                  placeholder="Select specialization"
                  options={specializationOptions}
                  error={fieldErrors.specialization}
                  disabled={isSaving}
                  required
                />

                <Input
                  label="Qualifications"
                  name="qualifications"
                  value={values.qualifications}
                  onChange={(e) =>
                    updateField("qualifications", e.target.value)
                  }
                  placeholder="e.g., MBBS, MD"
                  leftAddon={<Award className="h-4 w-4" />}
                  error={fieldErrors.qualifications}
                  disabled={isSaving}
                  required
                />

                <Input
                  label="Medical License Number"
                  name="licenseNumber"
                  value={values.licenseNumber}
                  onChange={(e) => updateField("licenseNumber", e.target.value)}
                  placeholder={
                    env.useMockAuth
                      ? "e.g., HB-MD-48210"
                      : "Not supported by backend"
                  }
                  hint={
                    env.useMockAuth
                      ? undefined
                      : "Not persisted by the current backend profile API."
                  }
                  leftAddon={<FileBadge2 className="h-4 w-4" />}
                  error={fieldErrors.licenseNumber}
                  disabled={isSaving || !env.useMockAuth}
                  required={env.useMockAuth}
                />

                <Input
                  label="Clinic / Hospital Affiliation"
                  name="hospitalAffiliation"
                  value={values.hospitalAffiliation}
                  onChange={(e) =>
                    updateField("hospitalAffiliation", e.target.value)
                  }
                  placeholder={
                    env.useMockAuth
                      ? "Optional primary hospital or clinic"
                      : "Not supported by backend"
                  }
                  hint={
                    env.useMockAuth
                      ? undefined
                      : "Not persisted by the current backend profile API."
                  }
                  leftAddon={<Building2 className="h-4 w-4" />}
                  error={fieldErrors.hospitalAffiliation}
                  disabled={isSaving || !env.useMockAuth}
                />

                <Input
                  label="Years of Experience"
                  type="number"
                  name="yearsOfExperience"
                  min={0}
                  max={65}
                  step={1}
                  value={values.yearsOfExperience}
                  onChange={(e) =>
                    updateField("yearsOfExperience", e.target.value)
                  }
                  leftAddon={<Stethoscope className="h-4 w-4" />}
                  error={fieldErrors.yearsOfExperience}
                  disabled={isSaving}
                  required
                />

                <Input
                  label="Consultation Fee (USD)"
                  type="number"
                  name="consultationFee"
                  min={0}
                  max={10000}
                  step="0.01"
                  value={values.consultationFee}
                  onChange={(e) =>
                    updateField("consultationFee", e.target.value)
                  }
                  leftAddon={<DollarSign className="h-4 w-4" />}
                  error={fieldErrors.consultationFee}
                  disabled={isSaving}
                  required
                />
              </div>
            </FormSection>

            <FormSection
              title="Professional Biography"
              description="Shown on your public doctor card when patients book consultations."
            >
              <Textarea
                label="Biography"
                name="bio"
                rows={4}
                value={values.bio}
                onChange={(e) => updateField("bio", e.target.value)}
                placeholder="Summarize your clinical experience, focus areas, and patient care philosophy..."
                hint={`${values.bio.trim().length} / 1000 characters (minimum 20)`}
                error={fieldErrors.bio}
                disabled={isSaving}
                required
              />
            </FormSection>

            <FormActions>
              <Button
                type="button"
                variant="outline"
                onClick={handleReset}
                disabled={!isDirty || isSaving}
              >
                Reset Changes
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSaving}
                disabled={!isDirty}
              >
                Save Profile
              </Button>
            </FormActions>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
