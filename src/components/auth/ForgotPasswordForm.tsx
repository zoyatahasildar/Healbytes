"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import { DOCTOR_ROUTES, PATIENT_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";
import { env } from "@/lib/env";
import {
  validateForgotPasswordForm,
  validatePasswordStrength,
  type ValidationErrors,
} from "@/lib/validators";
import { accountSecurityService } from "@/services";
import { Form } from "@/components/forms";
import { Alert, Button, Input, PasswordInput } from "@/components/ui";

export interface ForgotPasswordFormProps {
  portal?: "doctor" | "patient";
}

export function ForgotPasswordForm({ portal = "doctor" }: ForgotPasswordFormProps) {
  const { forgotPassword } = useAuth();
  const loginHref =
    portal === "patient" ? PATIENT_ROUTES.login : DOCTOR_ROUTES.login;
  const emailPlaceholder =
    portal === "patient" ? "patient@example.com" : "doctor@healbytes.com";

  const [mode, setMode] = React.useState<"request" | "reset">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("token")) return "reset";
    }
    return "request";
  });

  const [email, setEmail] = React.useState("");
  const [resetToken, setResetToken] = React.useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("token") || "";
    }
    return "";
  });
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");

  const [fieldErrors, setFieldErrors] = React.useState<
    ValidationErrors<"email" | "token" | "newPassword" | "confirmPassword">
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(
    null
  );
  const [resetSuccess, setResetSuccess] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleRequestSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setFormError(null);

    const errors = validateForgotPasswordForm(email);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (portal === "patient") {
        if (!env.useMockAuth) {
          await accountSecurityService.forgotPassword(email.trim());
        }
        setSubmittedEmail(email.trim().toLowerCase());
      } else {
        const result = await forgotPassword({ email: email.trim() });
        setSubmittedEmail(result.email);
      }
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

  const handleResetSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const errors: ValidationErrors<
      "email" | "token" | "newPassword" | "confirmPassword"
    > = {};
    if (!resetToken.trim() || resetToken.trim().length < 16) {
      errors.token = "Enter the password reset token from your email.";
    }
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) errors.newPassword = pwErr;
    if (!confirmPassword || confirmPassword !== newPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await accountSecurityService.resetPassword({
        token: resetToken.trim(),
        newPassword,
      });
      setResetSuccess(true);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to reset password. Please request a fresh token."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (resetSuccess) {
    return (
      <div className="space-y-5">
        <Alert variant="success" title="Password updated">
          Your HealBytes password has been reset. You can now sign in with your
          new credentials.
        </Alert>
        <Link href={loginHref} className="block">
          <Button type="button" variant="primary" className="w-full" size="lg">
            Continue to Sign In
          </Button>
        </Link>
      </div>
    );
  }

  if (submittedEmail) {
    return (
      <div className="space-y-5">
        <Alert variant="success" title="Check your inbox">
          We sent password reset instructions to{" "}
          <span className="font-semibold">{submittedEmail}</span> if a matching
          HealBytes account exists.
        </Alert>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => {
              setSubmittedEmail(null);
              setMode("reset");
            }}
          >
            Enter Reset Token
          </Button>
          <Link href={loginHref} className="flex-1">
            <Button type="button" variant="primary" className="w-full">
              Back to Sign In
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (mode === "reset") {
    return (
      <Form onSubmit={handleResetSubmit} noValidate>
        {formError && (
          <Alert variant="error" title="Reset failed">
            {formError}
          </Alert>
        )}

        <Input
          label="Reset Token"
          name="token"
          value={resetToken}
          onChange={(e) => {
            setResetToken(e.target.value);
            if (fieldErrors.token) {
              setFieldErrors((p) => ({ ...p, token: undefined }));
            }
          }}
          placeholder="Paste the token from your reset email"
          leftAddon={<KeyRound className="h-4 w-4" />}
          error={fieldErrors.token}
          disabled={isSubmitting}
          required
        />

        <PasswordInput
          label="New Password"
          name="newPassword"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            if (fieldErrors.newPassword) {
              setFieldErrors((p) => ({ ...p, newPassword: undefined }));
            }
          }}
          placeholder="At least 8 characters with letters & numbers"
          error={fieldErrors.newPassword}
          disabled={isSubmitting}
          required
        />

        <PasswordInput
          label="Confirm New Password"
          name="confirmPassword"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (fieldErrors.confirmPassword) {
              setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
            }
          }}
          placeholder="Re-enter your new password"
          error={fieldErrors.confirmPassword}
          disabled={isSubmitting}
          required
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          Reset Password
        </Button>

        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setMode("request");
            }}
            className="font-medium text-sky-600 hover:text-sky-700"
          >
            Request another email
          </button>
          <Link
            href={loginHref}
            className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-sky-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Sign In
          </Link>
        </div>
      </Form>
    );
  }

  return (
    <Form onSubmit={handleRequestSubmit} noValidate>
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
        placeholder={emailPlaceholder}
        autoComplete="email"
        leftAddon={<Mail className="h-4 w-4" />}
        hint="We will send a secure link and token to reset your password."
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

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setMode("reset");
          }}
          className="font-medium text-sky-600 hover:text-sky-700"
        >
          Already have a token?
        </button>
        <Link
          href={loginHref}
          className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-sky-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Return to Sign In
        </Link>
      </div>
    </Form>
  );
}
