import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PATIENT_ROUTES } from "@/constants";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { PatientLoginForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";

export const metadata: Metadata = {
  title: "Patient Sign In",
};

export default function PatientLoginPage() {
  return (
    <AuthShell
      title="Patient Sign In"
      subtitle="Access your HealBytes appointments, prescriptions, messages, and medical records."
      portalLabel="Patient Portal"
      footerNote="HealBytes Patient Portal — Secure Healthcare Access"
      footer={
        <div className="space-y-1.5">
          <p>
            New to HealBytes?{" "}
            <Link
              href={PATIENT_ROUTES.register}
              className="font-medium text-sky-600 hover:text-sky-700"
            >
              Create a patient account
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            Are you a healthcare practitioner?{" "}
            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              className="font-medium text-teal-700 hover:text-teal-800"
            >
              Doctor Portal Sign In
            </Link>
          </p>
        </div>
      }
    >
      <React.Suspense
        fallback={
          <div className="py-8 text-center text-sm text-slate-500">
            Loading sign-in form...
          </div>
        }
      >
        <PatientLoginForm />
      </React.Suspense>
    </AuthShell>
  );
}
