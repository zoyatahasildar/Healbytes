import type { Metadata } from "next";
import Link from "next/link";
import { DOCTOR_ROUTES } from "@/constants";
import { ForgotPasswordForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";

export const metadata: Metadata = {
  title: "Forgot Password",
};

export default function DoctorForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset Password"
      subtitle="Enter your registered doctor email address to receive password reset instructions."
      footer={
        <>
          Need a new practitioner account?{" "}
          <Link
            href={DOCTOR_ROUTES.register}
            className="font-medium text-sky-600 hover:text-sky-700"
          >
            Register here
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
