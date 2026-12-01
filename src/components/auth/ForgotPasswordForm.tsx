"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  validateForgotPasswordForm,
  type ValidationErrors,
} from "@/lib/validators";
import { Form } from "@/components/forms";
import { Alert, Button, Input } from "@/components/ui";

export function ForgotPasswordForm() {
  const { forgotPassword } = useAuth();

  const [email, setEmail] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<"email">
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const errors = validateForgotPasswordForm(email);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const result = await forgotPassword({ email: email.trim() });
      setSubmittedEmail(result.email);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to send reset instructions right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedEmail) {
    return (
      <div className="space-y-5">
        <Alert variant="success" title="Check your inbox">
          We sent password reset instructions to{" "}
          <span className="font-semibold">{submittedEmail}</span> if a
          matching HealBytes doctor account exists.
        </Alert>

        <p className="text-xs leading-relaxed text-slate-500">
          Didn&apos;t receive the email? Check your spam folder or try again
          with your registered work email address.
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => setSubmittedEmail(null)}
          >
            Try another email
          </Button>
          <Link href={DOCTOR_ROUTES.login} className="flex-1">
            <Button type="button" variant="primary" className="w-full">
              Back to Sign In
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Form onSubmit={handleSubmit} noValidate>
      {!env.useMockAuth && (
        <Alert variant="warning" title="Password reset not yet available">
          Self-service password reset is not connected to a backend endpoint
          yet. Please contact your HealBytes administrator if you need account
          recovery.
        </Alert>
      )}

      {formError && (
        <Alert variant="error" title="Request failed">
          {formError}
        </Alert>
      )}

      <Input
        label="Registered Email Address"
        type="email"
        name="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (fieldErrors.email) {
            setFieldErrors({});
          }
        }}
        placeholder="doctor@healbytes.com"
        autoComplete="email"
        leftAddon={<Mail className="h-4 w-4" />}
        hint="We will send a secure link to reset your password."
        error={fieldErrors.email}
        disabled={isSubmitting}
        required
      />

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isSubmitting}
      >
        Send Reset Instructions
      </Button>

      <div className="text-center">
        <Link
          href={DOCTOR_ROUTES.login}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-sky-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Return to Sign In
        </Link>
      </div>
    </Form>
  );
}
