"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { PATIENT_ROUTES, resolveSafePatientRedirect } from "@/constants";
import { usePatientAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  validatePatientLoginForm,
  type ValidationErrors,
} from "@/lib/validators";
import { Form } from "@/components/forms";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  PasswordInput,
} from "@/components/ui";
import { mapApiFieldErrors } from "./patient-auth-helpers";

const PATIENT_LOGIN_API_FIELD_MAP: Record<string, "email" | "password"> = {
  email: "email",
  password: "password",
};

export function PatientLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, logout, isAuthenticated, isLoading, user } = usePatientAuth();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<"email" | "password">
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const redirectTarget = React.useMemo(
    () => resolveSafePatientRedirect(searchParams.get("redirect")),
    [searchParams]
  );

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

    router.replace(redirectTarget);
  }, [
    isAuthenticated,
    isLoading,
    isSubmitting,
    redirectTarget,
    router,
    successMessage,
    user?.role,
  ]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const errors = validatePatientLoginForm({ email, password, rememberMe });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const session = await login({
        email: email.trim(),
        password,
        rememberMe,
      });

      if (session.user?.role !== "PATIENT" || session.user?.isActive !== true) {
        await logout();
        setFormError(
          session.user?.role !== "PATIENT"
            ? "This account is not registered as a patient. Please sign in through the Doctor Portal."
            : "This patient account is inactive. Please contact support."
        );
        return;
      }

      setSuccessMessage("Signed in successfully. Opening your patient portal...");
      router.replace(redirectTarget);
    } catch (error) {
      const apiFieldErrors = mapApiFieldErrors(
        error,
        PATIENT_LOGIN_API_FIELD_MAP
      );
      if (Object.keys(apiFieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Form onSubmit={handleSubmit} noValidate>
      {formError && (
        <Alert variant="error" title="Sign in failed">
          {formError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Authenticated">
          {successMessage}
        </Alert>
      )}

      <div className="space-y-4">
        <Input
          label="Email Address"
          type="email"
          name="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          placeholder="patient@example.com"
          autoComplete="email"
          leftAddon={<Mail className="h-4 w-4" />}
          error={fieldErrors.email}
          disabled={isSubmitting}
          required
        />

        <PasswordInput
          label="Password"
          name="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          leftAddon={<Lock className="h-4 w-4" />}
          error={fieldErrors.password}
          disabled={isSubmitting}
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <Checkbox
            label="Remember me"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={isSubmitting}
          />

          <Link
            href={PATIENT_ROUTES.forgotPassword}
            className="text-sm font-medium text-sky-600 transition-colors hover:text-sky-700"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isSubmitting}
      >
        Sign In to Patient Portal
      </Button>

      {env.useMockAuth && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">
            Mock Authentication Mode
          </p>
          <p className="mt-0.5 text-slate-500">
            Register a new patient account in this browser to test signing in
            before connecting to the live backend API.
          </p>
          <div className="mt-2">
            <Link
              href={PATIENT_ROUTES.register}
              className="font-semibold text-sky-600 transition-colors hover:text-sky-700"
            >
              Register a patient account &rarr;
            </Link>
          </div>
        </div>
      )}
    </Form>
  );
}
