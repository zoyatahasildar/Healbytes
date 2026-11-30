import type { Metadata } from "next";
import { DoctorProfileSetupForm, ProtectedDoctorRoute } from "@/components/auth";
import { AuthShell } from "@/components/layout";
import { Badge } from "@/components/ui";

export const metadata: Metadata = {
  title: "Doctor Profile Setup",
};

export default function DoctorProfileSetupPage() {
  return (
    <ProtectedDoctorRoute requireCompletedProfile={false}>
      <AuthShell
        title="Complete Clinical Profile"
        subtitle="Confirm your medical license and practice details before entering the doctor dashboard."
        maxWidth="2xl"
        badge={<Badge variant="primary">Profile Setup Required</Badge>}
      >
        <DoctorProfileSetupForm />
      </AuthShell>
    </ProtectedDoctorRoute>
  );
}
