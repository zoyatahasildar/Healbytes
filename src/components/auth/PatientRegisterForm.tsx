"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  User,
} from "lucide-react";
import {
  PATIENT_BLOOD_GROUP_OPTIONS,
  PATIENT_GENDER_OPTIONS,
  PATIENT_ROUTES,
} from "@/constants";
import { usePatientAuth } from "@/hooks";
import {
  validatePatientRegisterForm,
  type PatientRegisterField,
  type PatientRegisterFormValues,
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
import { mapApiFieldErrors } from "./patient-auth-helpers";

const INITIAL_VALUES: PatientRegisterFormValues = {
  fullName: "",
  email: "",
  phoneNumber: "",
  password: "",
  confirmPassword: "",
  dateOfBirth: "",
  gender: "",
  bloodGroup: "",
  address: "",
  emergencyContact: "",
};

const PATIENT_REGISTER_API_FIELD_MAP: Record<string, PatientRegisterField> = {
  full_name: "fullName",
  email: "email",
  phone: "phoneNumber",
  password: "password",
  date_of_birth: "dateOfBirth",
  gender: "gender",
  blood_group: "bloodGroup",
  address: "address",
  emergency_contact: "emergencyContact",
};

export function PatientRegisterForm() {
  const router = useRouter();
  const { register, logout, isAuthenticated, isLoading, user } =
    usePatientAuth();

  const [values, setValues] =
    React.useState<PatientRegisterFormValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<PatientRegisterField>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const dobInputRef = React.useCallback((node: HTMLInputElement | null) => {
    if (!node) return;
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    node.max = `${year}-${month}-${day}`;
  }, []);

  React.useEffect(() => {
    if (
      isLoading ||
      !isAuthenticated ||
      user?.role !== "PATIENT" ||
      isSubmitting ||
      successMessage
    ) {
      return;
    }

    router.replace(PATIENT_ROUTES.dashboard);
  }, [
    isAuthenticated,
    isLoading,
    isSubmitting,
    router,
    successMessage,
    user?.role,
  ]);

  const updateField = <K extends PatientRegisterField>(
    field: K,
    value: PatientRegisterFormValues[K]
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

    const errors = validatePatientRegisterForm(values);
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
        dateOfBirth: values.dateOfBirth.trim() || undefined,
        gender: values.gender.trim() || undefined,
        bloodGroup: values.bloodGroup.trim() || undefined,
        address: values.address.trim() || undefined,
        emergencyContact: values.emergencyContact.trim() || undefined,
      });

      if (session.user?.role !== "PATIENT" || session.user?.isActive !== true) {
        await logout();
        setFormError(
          session.user?.role !== "PATIENT"
            ? "Unable to complete patient registration because the returned account role is invalid."
            : "This patient account is inactive. Please contact support."
        );
        return;
      }

      setSuccessMessage(
        "Account created. Redirecting to your patient dashboard..."
      );
      router.replace(PATIENT_ROUTES.dashboard);
    } catch (error) {
      const apiFieldErrors = mapApiFieldErrors(
        error,
        PATIENT_REGISTER_API_FIELD_MAP
      );
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }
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
              placeholder="Ananya Patel"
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
              placeholder="patient@example.com"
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
              Health &amp; Contact Details (Optional)
            </h2>
            <p className="text-xs text-slate-500">
              Helpful background for your care team. You can also add or update
              these later in your profile.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              ref={dobInputRef}
              label="Date of Birth"
              type="date"
              name="dateOfBirth"
              value={values.dateOfBirth}
              onChange={(e) => updateField("dateOfBirth", e.target.value)}
              autoComplete="bday"
              leftAddon={<Calendar className="h-4 w-4" />}
              error={fieldErrors.dateOfBirth}
              disabled={isSubmitting}
            />

            <Select
              label="Gender"
              name="gender"
              value={values.gender}
              onChange={(e) => updateField("gender", e.target.value)}
              options={[...PATIENT_GENDER_OPTIONS]}
              error={fieldErrors.gender}
              disabled={isSubmitting}
            />

            <Select
              label="Blood Group"
              name="bloodGroup"
              value={values.bloodGroup}
              onChange={(e) => updateField("bloodGroup", e.target.value)}
              options={[...PATIENT_BLOOD_GROUP_OPTIONS]}
              error={fieldErrors.bloodGroup}
              disabled={isSubmitting}
            />

            <Input
              label="Emergency Contact"
              name="emergencyContact"
              value={values.emergencyContact}
              onChange={(e) => updateField("emergencyContact", e.target.value)}
              placeholder="Name or phone number"
              leftAddon={<ShieldAlert className="h-4 w-4" />}
              error={fieldErrors.emergencyContact}
              disabled={isSubmitting}
            />

            <Textarea
              label="Home Address"
              name="address"
              rows={2}
              value={values.address}
              onChange={(e) => updateField("address", e.target.value)}
              placeholder="Street address, city, and postal code"
              hint="Optional — used for clinic visits and billing records."
              error={fieldErrors.address}
              disabled={isSubmitting}
              wrapperClassName="sm:col-span-2"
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
        Create Patient Account
      </Button>
    </Form>
  );
}
