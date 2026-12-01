import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientSettingsWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Account Settings",
};

export default function PatientSettingsPage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientSettingsWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
