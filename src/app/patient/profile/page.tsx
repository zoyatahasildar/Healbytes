import type { Metadata } from "next";
import { ProtectedPatientRoute } from "@/components/auth";
import { PatientShell } from "@/components/layout";
import { PatientProfileWorkspace } from "@/components/patient";

export const metadata: Metadata = {
  title: "Patient Profile",
};

export default function PatientProfilePage() {
  return (
    <ProtectedPatientRoute>
      <PatientShell>
        <PatientProfileWorkspace />
      </PatientShell>
    </ProtectedPatientRoute>
  );
}
