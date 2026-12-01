"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Lock,
  Mail,
  Phone,
  Stethoscope,
  User,
} from "lucide-react";
import { DOCTOR_ROUTES, MEDICAL_SPECIALIZATIONS } from "@/constants";
import { useAuth } from "@/hooks";
import {
  validateDoctorRegisterForm,
  type DoctorRegisterField,
  type DoctorRegisterFormValues,
  type ValidationErrors,
} from "@/lib/validators";
import { Form } from "@/components/forms";
import {
  Alert,
  Button,
  Input,
  PasswordInput,
  Select,
  Textarea,
} from "@/components/ui";

const INITIAL_VALUES: DoctorRegisterFormValues = {
  fullName: "",
  email: "",
  phoneNumber: "",
  password: "",
  confirmPassword: "",
  specialization: "",
  qualifications: "",
  yearsOfExperience: "",
  consultationFee: "",
  bio: "",
};

export function DoctorRegisterForm() {
  const router = useRouter();
  const { register, isAuthenticated, isLoading, requiresProfileSetup } =
    useAuth();

  const [values, setValues] =
    React.useState<DoctorRegisterFormValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<DoctorRegisterField>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (isLoading || !isAuthenticated || isSubmitting || successMessage) return;

    router.replace(
      requiresProfileSetup
        ? DOCTOR_ROUTES.profileSetup
        : DOCTOR_ROUTES.dashboard
    );
  }, [
    isAuthenticated,
    isLoading,
    isSubmitting,
    requiresProfileSetup,
    router,
    successMessage,
  ]);

  const updateField = <K extends DoctorRegisterField>(
    field: K,
    value: DoctorRegisterFormValues[K]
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

    const errors = validateDoctorRegisterForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const session = await register({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phoneNumber: values.phoneNumber.trim(),
        password: values.password,
        confirmPassword: values.confirmPassword,
        specialization: values.specialization,
        qualifications: values.qualifications.trim(),
        yearsOfExperience: Number(values.yearsOfExperience),
        consultationFee: Number(values.consultationFee),
        bio: values.bio.trim(),
      });

      setSuccessMessage(
        session.requiresProfileSetup
          ? "Account created. Redirecting to final clinical profile setup..."
          : "Account created. Redirecting to your doctor dashboard..."
      );

      router.replace(
        session.requiresProfileSetup
          ? DOCTOR_ROUTES.profileSetup
          : DOCTOR_ROUTES.dashboard
      );
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to create your account right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit} noValidate>
      {formError && (
        <Alert variant="error" title="Registration failed">
          {formError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Registration complete">
          {successMessage}
        </Alert>
      )}

      <div className="space-y-6">
        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Account Information
            </h2>
            <p className="text-xs text-slate-500">
              Your primary login credentials and contact details.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              name="fullName"
              value={values.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
              placeholder="Dr. Sarah Jenkins"
              autoComplete="name"
              leftAddon={<User className="h-4 w-4" />}
              error={fieldErrors.fullName}
              disabled={isSubmitting}
              wrapperClassName="sm:col-span-2"
              required
            />

            <Input
              label="Email Address"
              type="email"
              name="email"
              value={values.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="doctor@healbytes.com"
              autoComplete="email"
              leftAddon={<Mail className="h-4 w-4" />}
              error={fieldErrors.email}
              disabled={isSubmitting}
              required
            />

            <Input
              label="Phone Number"
              type="tel"
              name="phoneNumber"
              value={values.phoneNumber}
              onChange={(e) => updateField("phoneNumber", e.target.value)}
              placeholder="+1 (555) 234-5678"
              autoComplete="tel"
              leftAddon={<Phone className="h-4 w-4" />}
              error={fieldErrors.phoneNumber}
              disabled={isSubmitting}
              required
            />

            <PasswordInput
              label="Password"
              name="password"
              value={values.password}
              onChange={(e) => updateField("password", e.target.value)}
              placeholder="Create a strong password"
              autoComplete="new-password"
              leftAddon={<Lock className="h-4 w-4" />}
              hint="Min 8 characters with uppercase, lowercase, and a number."
              error={fieldErrors.password}
              disabled={isSubmitting}
              required
            />

            <PasswordInput
              label="Confirm Password"
              name="confirmPassword"
              value={values.confirmPassword}
              onChange={(e) => updateField("confirmPassword", e.target.value)}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              leftAddon={<Lock className="h-4 w-4" />}
              error={fieldErrors.confirmPassword}
              disabled={isSubmitting}
              required
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="border-b border-slate-100 pb-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Clinical Credentials
            </h2>
            <p className="text-xs text-slate-500">
              Details displayed to patients after profile verification.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
              placeholder="e.g., MBBS, MD (Internal Medicine)"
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
              placeholder="Summarize your clinical background, areas of focus, and approach to patient care..."
              hint={`${values.bio.trim().length} / 1000 characters (minimum 20)`}
              error={fieldErrors.bio}
              disabled={isSubmitting}
              wrapperClassName="sm:col-span-2"
              required
            />
          </div>
        </div>
      </div>

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isSubmitting}
      >
        Create Doctor Account
      </Button>
    </Form>
  );
}
