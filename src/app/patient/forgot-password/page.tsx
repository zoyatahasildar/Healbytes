import type { Metadata } from "next";
import Link from "next/link";
import { PATIENT_ROUTES } from "@/constants";
import { ForgotPasswordForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";

export const metadata: Metadata = {
  title: "Reset Password",
};

export default function PatientForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset Password"
      subtitle="Enter your registered patient email address to receive password reset instructions."
      portalLabel="Patient Portal"
      footerNote="HealBytes Patient Portal — Secure Healthcare Access"
      footer={
        <>
          Need a new patient account?{" "}
          <Link
            href={PATIENT_ROUTES.register}
            className="font-medium text-sky-600 hover:text-sky-700"
          >
            Create a patient account
          </Link>
        </>
      }
    >
      <ForgotPasswordForm portal="patient" />
    </AuthShell>
  );
}
