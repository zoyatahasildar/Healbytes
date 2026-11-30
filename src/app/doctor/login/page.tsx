import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DOCTOR_ROUTES } from "@/constants";
import { DoctorLoginForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";

export const metadata: Metadata = {
  title: "Doctor Sign In",
};

export default function DoctorLoginPage() {
  return (
    <AuthShell
      title="Doctor Sign In"
      subtitle="Access your HealBytes clinical schedule, patients, and consultations."
      footer={
        <>
          New to HealBytes?{" "}
          <Link
            href={DOCTOR_ROUTES.register}
            className="font-medium text-sky-600 hover:text-sky-700"
          >
            Create a doctor account
          </Link>
        </>
      }
    >
      <React.Suspense fallback={null}>
        <DoctorLoginForm />
      </React.Suspense>
    </AuthShell>
  );
}
