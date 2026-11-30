"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  validateDoctorLoginForm,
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

export function DoctorLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated, isLoading, requiresProfileSetup } = useAuth();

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

  const redirectTarget = React.useMemo(() => {
    const requested = searchParams.get("redirect");
    const blockedAuthPaths = new Set<string>([
      DOCTOR_ROUTES.login,
      DOCTOR_ROUTES.register,
      DOCTOR_ROUTES.forgotPassword,
    ]);
    if (
      requested &&
      requested.startsWith("/doctor/") &&
      !blockedAuthPaths.has(requested)
    ) {
      return requested;
    }
    return DOCTOR_ROUTES.dashboard;
  }, [searchParams]);

  React.useEffect(() => {
    if (isLoading || !isAuthenticated || isSubmitting || successMessage) return;

    router.replace(
      requiresProfileSetup ? DOCTOR_ROUTES.profileSetup : redirectTarget
    );
  }, [
    isAuthenticated,
    isLoading,
    isSubmitting,
    redirectTarget,
    requiresProfileSetup,
    router,
    successMessage,
  ]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const errors = validateDoctorLoginForm({ email, password, rememberMe });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const session = await login({
        email: email.trim(),
        password,
        rememberMe,
      });

      setSuccessMessage("Signed in successfully. Opening your workspace...");
      const destination = session.requiresProfileSetup
        ? DOCTOR_ROUTES.profileSetup
        : redirectTarget;
      router.replace(destination);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword("HealBytes@2026");
    setFieldErrors({});
    setFormError(null);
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
          placeholder="doctor@healbytes.com"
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
            href={DOCTOR_ROUTES.forgotPassword}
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
        Sign In to Doctor Portal
      </Button>

      {env.useMockAuth && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">
            Temporary Mock Auth Mode
          </p>
          <p className="mt-0.5 text-slate-500">
            Use a test account below until Member 3 connects the live backend:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillDemoAccount("doctor@healbytes.com")}
            >
              Fill Verified Doctor
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillDemoAccount("onboarding@healbytes.com")}
            >
              Fill Onboarding Doctor
            </Button>
          </div>
        </div>
      )}
    </Form>
  );
}
