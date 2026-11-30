import type { Metadata } from "next";
import Link from "next/link";
import { DOCTOR_ROUTES } from "@/constants";
import { DoctorRegisterForm } from "@/components/auth";
import { AuthShell } from "@/components/layout";
import { Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Doctor Registration",
};

export default function DoctorRegisterPage() {
  return (
    <AuthShell
      title="Doctor Registration"
      subtitle="Create your HealBytes practitioner account to manage consultations and patient care."
      maxWidth="2xl"
      badge={<Badge variant="teal">Practitioner Onboarding</Badge>}
      footer={
        <>
          Already registered?{" "}
          <Link
            href={DOCTOR_ROUTES.login}
            className="font-medium text-sky-600 hover:text-sky-700"
          >
            Sign in instead
          </Link>
        </>
      }
    >
      <DoctorRegisterForm />
    </AuthShell>
  );
}
