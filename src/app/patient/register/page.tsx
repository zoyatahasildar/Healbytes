import type { Metadata } from "next";
import Link from "next/link";
import { PATIENT_ROUTES } from "@/constants";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { PatientRegisterForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";
import { Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Patient Registration",
};

export default function PatientRegisterPage() {
  return (
    <AuthShell
      title="Patient Registration"
      subtitle="Create your HealBytes patient account to book consultations and manage your care."
      maxWidth="2xl"
      portalLabel="Patient Portal"
      footerNote="HealBytes Patient Portal — Secure Healthcare Access"
      badge={<Badge variant="teal">Patient Onboarding</Badge>}
      footer={
        <div className="space-y-1.5">
          <p>
            Already registered?{" "}
            <Link
              href={PATIENT_ROUTES.login}
              className="font-medium text-sky-600 hover:text-sky-700"
            >
              Sign in instead
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            Practitioner?{" "}
            <Link
              href={PUBLIC_ROUTES.doctorLogin}
              className="font-medium text-teal-700 hover:text-teal-800"
            >
              Go to Doctor Portal
            </Link>
          </p>
        </div>
      }
    >
      <PatientRegisterForm />
    </AuthShell>
  );
}
